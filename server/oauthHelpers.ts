import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;
const MAX_WEBHOOK_EVENTS = 150;

export type MetaChannel = 'instagram' | 'whatsapp';

export interface PendingStateEntry {
  nonceHash: string;
  channel: MetaChannel;
  expiresAt: number;
}

export interface ConnectedMetaAccount {
  channel: MetaChannel;
  accessToken: string;
  accountId: string;
  accountName: string;
  pageId?: string;
  phoneNumberId?: string;
  connectedAt: string;
}

export interface SessionEntry {
  accounts: Partial<Record<MetaChannel, ConnectedMetaAccount>>;
  expiresAt: number;
}

export interface AutomationRule {
  enabled: boolean;
  requireApproval: boolean;
  businessHoursOnly: boolean;
  maxRepliesPerConversation: number;
  tone: 'consultivo' | 'objetivo' | 'acolhedor' | 'formal';
}

export interface WebhookAutomationEvent {
  id: string;
  channel: 'whatsapp' | 'instagram' | 'gmail';
  source: 'webhook_real' | 'gmail_real' | 'teste_fluxo';
  senderId: string;
  senderName: string;
  incomingText: string;
  receivedAt: string;
  aiSummary: string;
  aiReply: string;
  aiEngine: 'gemini' | 'demo_fallback';
  priority: 'alta' | 'media' | 'baixa';
  recommendedPropertyIds: string[];
  status: 'aguardando_aprovacao' | 'enviado_automaticamente' | 'aprovado_enviado' | 'rejeitado' | 'erro_envio';
  deliveryNote?: string;
}

const globalStore = globalThis as typeof globalThis & {
  __veyraOAuthPendingStates?: Map<string, PendingStateEntry>;
  __veyraMetaSessions?: Map<string, SessionEntry>;
  __veyraWebhookEvents?: WebhookAutomationEvent[];
  __veyraAutomationRules?: Record<'whatsapp' | 'instagram' | 'gmail', AutomationRule>;
};

const pendingStates = (globalStore.__veyraOAuthPendingStates ??= new Map());
const sessions = (globalStore.__veyraMetaSessions ??= new Map());
export const webhookEvents = (globalStore.__veyraWebhookEvents ??= []);
export const automationRules = (globalStore.__veyraAutomationRules ??= {
  whatsapp: {
    enabled: true,
    requireApproval: true,
    businessHoursOnly: false,
    maxRepliesPerConversation: 3,
    tone: 'consultivo',
  },
  instagram: {
    enabled: true,
    requireApproval: true,
    businessHoursOnly: false,
    maxRepliesPerConversation: 3,
    tone: 'acolhedor',
  },
  gmail: {
    enabled: true,
    requireApproval: true,
    businessHoursOnly: true,
    maxRepliesPerConversation: 2,
    tone: 'formal',
  },
});

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'veyra_meta_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    return originHeader === getExpectedOrigin();
  } catch {
    return false;
  }
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(channel: MetaChannel): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    channel,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): { valid: boolean; channel?: MetaChannel } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { valid: false };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const ok =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  return ok ? { valid: true, channel: entry.channel } : { valid: false };
}

export function saveMetaAccountToSession(
  sessionId: string,
  account: ConnectedMetaAccount
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  const existing = sessions.get(sessionId);
  sessions.set(sessionId, {
    accounts: {
      ...(existing?.accounts ?? {}),
      [account.channel]: account,
    },
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getMetaSession(sessionId: string | undefined): SessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function removeMetaChannelFromSession(
  sessionId: string | undefined,
  channel?: MetaChannel
): void {
  if (!sessionId) return;
  if (!channel) {
    sessions.delete(sessionId);
    return;
  }
  const entry = sessions.get(sessionId);
  if (!entry) return;
  delete entry.accounts[channel];
  if (Object.keys(entry.accounts).length === 0) {
    sessions.delete(sessionId);
  }
}

export function getAnyConnectedAccount(channel: MetaChannel): ConnectedMetaAccount | null {
  const now = Date.now();
  for (const entry of sessions.values()) {
    if (entry.expiresAt <= now) continue;
    const acc = entry.accounts[channel];
    if (acc) return acc;
  }
  return null;
}

export function pushWebhookEvent(event: WebhookAutomationEvent): void {
  webhookEvents.unshift(event);
  if (webhookEvents.length > MAX_WEBHOOK_EVENTS) {
    webhookEvents.length = MAX_WEBHOOK_EVENTS;
  }
}

export function verifyMetaWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expectedHex = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');
  const providedHex = signatureHeader.slice('sha256='.length);
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  channel?: MetaChannel,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', channel }
    : { type: 'OAUTH_AUTH_ERROR', channel, error: errorMessage || 'Falha na autenticação' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Conta conectada com sucesso. Esta janela será fechada automaticamente.'
    : 'Não foi possível concluir a conexão. Você pode fechar esta janela e tentar novamente.';

  return `<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8" /><title>Veyra — Conexão OAuth</title></head>
  <body style="font-family: Inter, system-ui, sans-serif; padding: 24px; color: #101828; background: #F5F7FA;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
