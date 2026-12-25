import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type MobileProvider = 'mpesa' | 'tigopesa' | 'airtelmoney' | 'halopesa';
type PaymentStatus = 'pending' | 'awaiting_pin' | 'paid' | 'failed' | 'cancelled' | 'expired';

interface PaymentRecord {
  paymentId: string;
  provider: MobileProvider;
  phoneMasked: string;
  amount: number;
  currency: 'TZS';
  reference: string;
  description: string;
  customerName: string;
  status: PaymentStatus;
  mode: 'live' | 'sandbox';
  externalRef: string;
  message: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

const PROVIDER_CONFIG: Record<MobileProvider, { label: string; azamName: string }> = {
  mpesa: { label: 'M-Pesa', azamName: 'Mpesa' },
  tigopesa: { label: 'Mixx / Tigo Pesa', azamName: 'Tigo' },
  airtelmoney: { label: 'Airtel Money', azamName: 'Airtel' },
  halopesa: { label: 'HaloPesa', azamName: 'Halopesa' },
};

const VALID_PROVIDERS = new Set<string>(Object.keys(PROVIDER_CONFIG));
const MAX_STORED_PAYMENTS = 500;
const PAYMENT_TTL_MS = 3 * 60 * 1000; // 3 minutes USSD prompt timeout

const paymentStore = new Map<string, PaymentRecord>();

// Server-side gateway configuration (never exposed to browser)
const AZAMPAY_APP_NAME = (process.env.AZAMPAY_APP_NAME || '').trim();
const AZAMPAY_CLIENT_ID = (process.env.AZAMPAY_CLIENT_ID || '').trim();
const AZAMPAY_CLIENT_SECRET = (process.env.AZAMPAY_CLIENT_SECRET || '').trim();
const AZAMPAY_ENV = (process.env.AZAMPAY_ENV || 'sandbox').trim().toLowerCase() === 'production'
  ? 'production'
  : 'sandbox';
const PAYMENT_WEBHOOK_SECRET = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

const IS_LIVE_GATEWAY = Boolean(AZAMPAY_APP_NAME && AZAMPAY_CLIENT_ID && AZAMPAY_CLIENT_SECRET);
const GATEWAY_MODE: 'live' | 'sandbox' = IS_LIVE_GATEWAY ? 'live' : 'sandbox';

// Allowlisted AzamPay API hosts (prevents SSRF)
const AZAMPAY_AUTH_URL =
  AZAMPAY_ENV === 'production'
    ? 'https://authenticator.azampay.co.tz/AppRegistration/GenerateToken'
    : 'https://authenticator-sandbox.azampay.co.tz/AppRegistration/GenerateToken';
const AZAMPAY_CHECKOUT_URL =
  AZAMPAY_ENV === 'production'
    ? 'https://checkout.azampay.co.tz/azampay/mno/checkout'
    : 'https://sandbox.azampay.co.tz/azampay/mno/checkout';

let cachedToken: { token: string; expiresAt: number } | null = null;

function pruneExpiredPayments() {
  const now = Date.now();
  for (const [id, rec] of paymentStore.entries()) {
    if ((rec.status === 'pending' || rec.status === 'awaiting_pin') && now > rec.expiresAt) {
      rec.status = 'expired';
      rec.message = 'Muda wa kuthibitisha malipo kwenye simu umekwisha.';
      rec.updatedAt = now;
    }
    // Remove very old records (> 1 hour)
    if (now - rec.updatedAt > 60 * 60 * 1000) {
      paymentStore.delete(id);
    }
  }
  if (paymentStore.size > MAX_STORED_PAYMENTS) {
    const oldest = Array.from(paymentStore.values())
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, paymentStore.size - MAX_STORED_PAYMENTS);
    oldest.forEach((o) => paymentStore.delete(o.paymentId));
  }
}

function normalizeAndValidateTzPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '');
  let normalized = '';
  if (digits.startsWith('255') && digits.length === 12) {
    normalized = digits;
  } else if (digits.startsWith('0') && digits.length === 10) {
    normalized = `255${digits.slice(1)}`;
  } else if ((digits.startsWith('6') || digits.startsWith('7')) && digits.length === 9) {
    normalized = `255${digits}`;
  } else {
    return null;
  }
  if (!/^255[67]\d{8}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

function maskPhone(normalized: string): string {
  // 255754123456 -> 0754 *** 456
  const local = `0${normalized.slice(3)}`;
  return `${local.slice(0, 4)} *** ${local.slice(7)}`;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t<>]/g, ' ').trim().slice(0, maxLen);
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getAzamPayToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }
  const resp = await fetch(AZAMPAY_AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      appName: AZAMPAY_APP_NAME,
      clientId: AZAMPAY_CLIENT_ID,
      clientSecret: AZAMPAY_CLIENT_SECRET,
    }),
  });
  if (!resp.ok) {
    throw new Error('Gateway authentication failed');
  }
  const body = (await resp.json()) as {
    data?: { accessToken?: string; expire?: string };
  };
  const token = body.data?.accessToken;
  if (!token) {
    throw new Error('Gateway returned no access token');
  }
  const parsedExpiry = body.data?.expire ? Date.parse(body.data.expire) : NaN;
  cachedToken = {
    token,
    expiresAt: Number.isFinite(parsedExpiry) ? parsedExpiry : Date.now() + 50 * 60_000,
  };
  return token;
}

function generateReference(provider: MobileProvider): string {
  const prefixMap: Record<MobileProvider, string> = {
    mpesa: 'MP',
    tigopesa: 'TP',
    airtelmoney: 'AM',
    halopesa: 'HP',
  };
  const randomCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefixMap[provider]}-${Date.now().toString(36).toUpperCase().slice(-4)}${randomCode}`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Public non-secret gateway config for UI rendering
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    res.json({
      mode: GATEWAY_MODE,
      environment: IS_LIVE_GATEWAY ? AZAMPAY_ENV : 'sandbox',
      providerName: IS_LIVE_GATEWAY ? 'AzamPay' : 'Sandbox',
      webhookConfigured: Boolean(PAYMENT_WEBHOOK_SECRET),
      supportedProviders: (Object.keys(PROVIDER_CONFIG) as MobileProvider[]).map((key) => ({
        id: key,
        label: PROVIDER_CONFIG[key].label,
      })),
    });
  });

  // Initiate a mobile money USSD push request
  app.post('/api/payments/initiate', async (req: Request, res: Response) => {
    pruneExpiredPayments();

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Ombi la malipo haliko sahihi.' });
      return;
    }

    const rawProvider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';
    if (!VALID_PROVIDERS.has(rawProvider)) {
      res.status(400).json({ error: 'Chagua mtandao sahihi (M-Pesa, Mixx/Tigo Pesa, Airtel Money, au HaloPesa).' });
      return;
    }
    const provider = rawProvider as MobileProvider;

    const normalizedPhone = normalizeAndValidateTzPhone(body.phone);
    if (!normalizedPhone) {
      res.status(400).json({ error: 'Weka namba sahihi ya Tanzania (mf. 0754 123 456).' });
      return;
    }

    const rawAmount = Number(body.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 100 || rawAmount > 50_000_000) {
      res.status(400).json({ error: 'Kiasi cha malipo lazima kiwe kati ya TZS 100 na TZS 50,000,000.' });
      return;
    }
    const amount = Math.round(rawAmount);

    const reference = sanitizeText(body.reference, 40) || `DK-${Date.now().toString(36).toUpperCase()}`;
    const description = sanitizeText(body.description, 100) || 'Malipo ya bidhaa';
    const customerName = sanitizeText(body.customerName, 60) || 'Mteja';

    const paymentId = crypto.randomUUID();
    const now = Date.now();
    const externalRef = generateReference(provider);

    const record: PaymentRecord = {
      paymentId,
      provider,
      phoneMasked: maskPhone(normalizedPhone),
      amount,
      currency: 'TZS',
      reference,
      description,
      customerName,
      status: 'awaiting_pin',
      mode: GATEWAY_MODE,
      externalRef,
      message: `Ombi la malipo limetumwa kwenye ${recordProviderLabel(provider)} (${maskPhone(normalizedPhone)}).`,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + PAYMENT_TTL_MS,
    };

    if (IS_LIVE_GATEWAY) {
      try {
        const token = await getAzamPayToken();
        const checkoutResp = await fetch(AZAMPAY_CHECKOUT_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            accountNumber: normalizedPhone,
            amount: String(amount),
            currency: 'TZS',
            externalId: paymentId,
            provider: PROVIDER_CONFIG[provider].azamName,
            additionalProperties: {
              reference,
              description,
              customerName,
            },
          }),
        });

        const checkoutJson = (await checkoutResp.json().catch(() => ({}))) as {
          success?: boolean;
          transactionId?: string;
          message?: string;
        };

        if (!checkoutResp.ok || checkoutJson.success === false) {
          record.status = 'failed';
          record.message =
            sanitizeText(checkoutJson.message, 120) ||
            'Imeshindwa kutuma ombi la malipo kwenye mtandao. Jaribu tena.';
          record.updatedAt = Date.now();
          paymentStore.set(paymentId, record);
          res.status(502).json(record);
          return;
        }

        if (checkoutJson.transactionId) {
          record.externalRef = sanitizeText(checkoutJson.transactionId, 64) || externalRef;
        }
        record.message = `Tafadhali weka PIN yako ya ${PROVIDER_CONFIG[provider].label} kwenye simu (${record.phoneMasked}) kukamilisha malipo.`;
      } catch {
        res.status(502).json({
          error: 'Imeshindwa kuwasiliana na mfumo wa malipo kwa sasa. Jaribu tena baadaye.',
        });
        return;
      }
    } else {
      record.message = `[Majaribio] Ombi la ${PROVIDER_CONFIG[provider].label} limetumwa (${record.phoneMasked}). Tumia vitufe vya majaribio hapa chini kuthibitisha.`;
    }

    paymentStore.set(paymentId, record);
    res.status(201).json(record);
  });

  // Poll payment status strictly by server-issued paymentId
  app.get('/api/payments/:paymentId/status', (req: Request, res: Response) => {
    pruneExpiredPayments();
    const paymentId = req.params.paymentId;
    if (!/^[0-9a-f-]{36}$/i.test(paymentId)) {
      res.status(400).json({ error: 'Kitambulisho cha malipo si sahihi.' });
      return;
    }
    const record = paymentStore.get(paymentId);
    if (!record) {
      res.status(404).json({ error: 'Muamala haujapatikana.' });
      return;
    }
    res.json(record);
  });

  // Allow user to cancel a pending payment prompt
  app.post('/api/payments/:paymentId/cancel', (req: Request, res: Response) => {
    const paymentId = req.params.paymentId;
    if (!/^[0-9a-f-]{36}$/i.test(paymentId)) {
      res.status(400).json({ error: 'Kitambulisho cha malipo si sahihi.' });
      return;
    }
    const record = paymentStore.get(paymentId);
    if (!record) {
      res.status(404).json({ error: 'Muamala haujapatikana.' });
      return;
    }
    if (record.status === 'pending' || record.status === 'awaiting_pin') {
      record.status = 'cancelled';
      record.message = 'Ombi la malipo limeghairiwa.';
      record.updatedAt = Date.now();
    }
    res.json(record);
  });

  // Sandbox-only confirmation/failure simulator (strictly blocked when live gateway is active)
  app.post('/api/payments/:paymentId/sandbox-action', (req: Request, res: Response) => {
    if (IS_LIVE_GATEWAY) {
      res.status(403).json({ error: 'Hatua ya majaribio haipatikani kwenye mfumo halisi.' });
      return;
    }
    pruneExpiredPayments();
    const paymentId = req.params.paymentId;
    if (!/^[0-9a-f-]{36}$/i.test(paymentId)) {
      res.status(400).json({ error: 'Kitambulisho cha malipo si sahihi.' });
      return;
    }
    const record = paymentStore.get(paymentId);
    if (!record) {
      res.status(404).json({ error: 'Muamala haujapatikana.' });
      return;
    }
    if (record.status !== 'awaiting_pin' && record.status !== 'pending') {
      res.json(record);
      return;
    }
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    if (action === 'confirm') {
      record.status = 'paid';
      record.message = `Malipo ya TZS ${record.amount.toLocaleString('en-US')} yamethibitishwa (${record.externalRef}).`;
    } else if (action === 'fail') {
      record.status = 'failed';
      record.message = 'Malipo hayakukamilika. Salio halitoshi au PIN si sahihi.';
    } else if (action === 'cancel') {
      record.status = 'cancelled';
      record.message = 'Mteja ameghairi ombi la malipo.';
    } else {
      res.status(400).json({ error: 'Hatua haijulikani.' });
      return;
    }
    record.updatedAt = Date.now();
    res.json(record);
  });

  // Verified server-to-server webhook callback for AzamPay
  app.post('/api/payments/webhook', (req: Request, res: Response) => {
    if (IS_LIVE_GATEWAY && !PAYMENT_WEBHOOK_SECRET) {
      res.status(503).json({ error: 'Webhook secret not configured.' });
      return;
    }
    if (PAYMENT_WEBHOOK_SECRET) {
      const provided = String(
        req.headers['x-webhook-secret'] || req.headers['x-azampay-signature'] || ''
      ).trim();
      if (!provided || !safeEqual(provided, PAYMENT_WEBHOOK_SECRET)) {
        res.status(401).json({ error: 'Unauthorized webhook request.' });
        return;
      }
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid webhook payload.' });
      return;
    }

    const externalId = sanitizeText(body.externalreference || body.externalId || body.utilityref, 64);
    const transStatus = sanitizeText(body.transactionstatus || body.status, 32).toLowerCase();
    const transId = sanitizeText(body.transid || body.transactionId, 64);

    if (!externalId || !paymentStore.has(externalId)) {
      res.status(404).json({ error: 'Payment reference not found.' });
      return;
    }

    const record = paymentStore.get(externalId)!;
    if (record.status === 'paid') {
      // Idempotent acknowledgement
      res.json({ ok: true });
      return;
    }

    if (transStatus === 'success' || transStatus === 'paid' || transStatus === 'completed') {
      record.status = 'paid';
      if (transId) record.externalRef = transId;
      record.message = `Malipo yamethibitishwa kupitia ${PROVIDER_CONFIG[record.provider].label} (${record.externalRef}).`;
    } else if (transStatus === 'failed' || transStatus === 'rejected') {
      record.status = 'failed';
      record.message = 'Malipo yameshindikana kwenye mtandao wa simu.';
    } else if (transStatus === 'cancelled') {
      record.status = 'cancelled';
      record.message = 'Malipo yameghairiwa na mteja.';
    }
    record.updatedAt = Date.now();
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Duka la Salvius server listening on http://localhost:${port} (payments: ${GATEWAY_MODE})`);
  });
}

function recordProviderLabel(provider: MobileProvider): string {
  return PROVIDER_CONFIG[provider].label;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
