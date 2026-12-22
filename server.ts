import 'dotenv/config';
import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  runContextualDemoAnalysis,
  type EngineAnalysisPayload,
  type EngineMessageSummary,
  type EnginePropertySummary,
} from './shared/aiEngine.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  automationRules,
  consumeOAuthState,
  createOAuthState,
  getAnyConnectedAccount,
  getMetaSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  pushWebhookEvent,
  removeMetaChannelFromSession,
  renderOAuthCallbackHtml,
  safeCompareStrings,
  saveMetaAccountToSession,
  verifyMetaWebhookSignature,
  webhookEvents,
  type MetaChannel,
  type WebhookAutomationEvent,
} from './server/oauthHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT']) || 3000;
const app = express();
app.disable('x-powered-by');
// CRITICAL for AI Studio reverse proxy so Secure + SameSite=None cookies are emitted
app.set('trust proxy', 1);
app.use(cookieParser());

// Preserve raw body strictly for Meta webhook HMAC signature verification
app.use(
  express.json({
    limit: '512kb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

const META_GRAPH_VERSION = 'v21.0';
const META_AUTHORIZE_URL = `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`;
const META_TOKEN_URL = `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`;

const META_SCOPES: Record<MetaChannel, string> = {
  instagram: 'instagram_basic,instagram_manage_messages,pages_show_list,pages_messaging',
  whatsapp: 'whatsapp_business_management,whatsapp_business_messaging,business_management',
};

const MessageSchema = z.object({
  sender: z.enum(['client', 'broker', 'system']),
  content: z.string().min(1).max(2000),
  sent_at: z.string().min(1).max(80),
});

const PropertySchema = z.object({
  id: z.string().min(1).max(80),
  code: z.string().min(1).max(40),
  title: z.string().min(1).max(160),
  neighborhood: z.string().min(1).max(100),
  city: z.string().min(1).max(100),
  transaction: z.enum(['venda', 'aluguel']),
  price: z.number().nonnegative(),
  area_m2: z.number().nonnegative(),
  bedrooms: z.number().int().nonnegative(),
  parking_spots: z.number().int().nonnegative(),
  type: z.enum(['Apartamento', 'Casa', 'Cobertura', 'Studio', 'Sala Comercial']),
  availability: z.enum(['disponivel', 'reservado', 'vendido', 'alugado']),
  near_beach: z.boolean(),
});

const AnalyzeRequestSchema = z.object({
  leadName: z.string().min(1).max(120),
  tone: z.enum(['consultivo', 'objetivo', 'acolhedor', 'formal']).default('consultivo'),
  messages: z.array(MessageSchema).min(1).max(60),
  properties: z.array(PropertySchema).max(100),
});

const AnalysisResponseSchema = z.object({
  intent: z.enum(['comprar', 'alugar', 'vender', 'anunciar', 'indefinido']),
  budget_min: z.number().nullable(),
  budget_max: z.number().nullable(),
  desired_neighborhoods: z.array(z.string()),
  desired_city: z.string().nullable(),
  property_type: z
    .enum(['Apartamento', 'Casa', 'Cobertura', 'Studio', 'Sala Comercial'])
    .nullable(),
  bedrooms: z.number().int().nonnegative().nullable(),
  payment_method: z.string().nullable(),
  timeline: z.string().nullable(),
  objections: z.array(z.string()),
  missing_info: z.array(z.string()),
  summary: z.string().min(1),
  priority: z.enum(['alta', 'media', 'baixa']),
  priority_justification: z.string().min(1),
  next_action: z.string().min(1),
  recommended_property_ids: z.array(z.string()),
  suggested_reply: z.string().min(1),
});

const AutomationRuleSchema = z.object({
  channel: z.enum(['whatsapp', 'instagram', 'gmail']),
  enabled: z.boolean(),
  requireApproval: z.boolean(),
  businessHoursOnly: z.boolean(),
  maxRepliesPerConversation: z.number().int().min(0).max(10),
  tone: z.enum(['consultivo', 'objetivo', 'acolhedor', 'formal']),
});

const SendChannelReplySchema = z.object({
  channel: z.enum(['whatsapp', 'instagram']),
  recipientId: z.string().min(1).max(120),
  text: z.string().min(1).max(2000),
  eventId: z.string().optional(),
});

const TestIncomingSchema = z.object({
  channel: z.enum(['whatsapp', 'instagram', 'gmail']),
  senderName: z.string().min(1).max(120),
  senderId: z.string().min(1).max(120),
  text: z.string().min(1).max(2000),
  properties: z.array(PropertySchema).max(100),
});

const GEMINI_MODEL = 'gemini-helium';

function hasUsableApiKey(): boolean {
  const key = process.env['GEMINI_API_KEY']?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function hasMetaConfig(): boolean {
  return Boolean(
    process.env['META_APP_ID']?.trim() && process.env['META_APP_SECRET']?.trim()
  );
}

async function generateCopilotAnalysis(params: {
  leadName: string;
  tone: 'consultivo' | 'objetivo' | 'acolhedor' | 'formal';
  messages: EngineMessageSummary[];
  properties: EnginePropertySummary[];
}): Promise<{
  engine: 'gemini' | 'demo_fallback';
  model_name: string;
  notice: string;
  analysis: EngineAnalysisPayload;
}> {
  const availableProperties = params.properties.filter((p) => p.availability === 'disponivel');
  const validAvailableIds = new Set(availableProperties.map((p) => p.id));

  if (!hasUsableApiKey()) {
    return {
      engine: 'demo_fallback',
      model_name: 'Simulação contextual local',
      notice:
        'Análise gerada em modo demonstrativo local (chave Gemini não configurada no servidor).',
      analysis: runContextualDemoAnalysis(
        params.leadName,
        params.messages,
        params.properties,
        params.tone
      ),
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env['GEMINI_API_KEY'],
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const catalogText = availableProperties
      .map(
        (p) =>
          `ID:${p.id} | ${p.code} | ${p.title} | ${p.neighborhood}, ${p.city} | ${p.transaction} | R$ ${p.price} | ${p.type} | ${p.bedrooms} quartos | ${p.area_m2}m² | ${p.parking_spots} vagas | próximo à praia: ${p.near_beach ? 'sim' : 'não'}`
      )
      .join('\n');

    const transcript = params.messages
      .filter((m) => m.sender !== 'system')
      .map((m) => `${m.sender === 'client' ? 'Cliente' : 'Corretor'}: ${m.content}`)
      .join('\n');

    const systemInstruction = `Você é o copiloto comercial da Veyra, um CRM imobiliário brasileiro em Salvador, Bahia.
Analise a conversa recebida e retorne JSON estrito seguindo o schema.
Regras obrigatórias:
- Escreva tudo em português do Brasil, de forma profissional, objetiva e natural.
- Nunca invente imóveis, preços, disponibilidade ou condições de financiamento.
- Recomende APENAS IDs presentes no catálogo DISPONÍVEL fornecido. Se nenhum imóvel for compatível, retorne lista vazia em recommended_property_ids e explique na resposta sugerida.
- Classifique priority (alta, media ou baixa) com justificativa baseada exclusivamente nas informações fornecidas pelo cliente.
- Na suggested_reply, use tom ${params.tone}, seja natural e comercial, sem repetir perguntas já respondidas.`;

    const promptInput = `Nome do cliente: ${params.leadName.split(' ')[0]}

HISTÓRICO DA CONVERSA:
${transcript}

CATÁLOGO DE IMÓVEIS DISPONÍVEIS:
${catalogText || '(Nenhum imóvel disponível no momento)'}`;

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: promptInput,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intent: {
              type: 'string',
              enum: ['comprar', 'alugar', 'vender', 'anunciar', 'indefinido'],
            },
            budget_min: { type: ['number', 'null'] },
            budget_max: { type: ['number', 'null'] },
            desired_neighborhoods: { type: 'array', items: { type: 'string' } },
            desired_city: { type: ['string', 'null'] },
            property_type: {
              type: ['string', 'null'],
              enum: ['Apartamento', 'Casa', 'Cobertura', 'Studio', 'Sala Comercial', null],
            },
            bedrooms: { type: ['integer', 'null'] },
            payment_method: { type: ['string', 'null'] },
            timeline: { type: ['string', 'null'] },
            objections: { type: 'array', items: { type: 'string' } },
            missing_info: { type: 'array', items: { type: 'string' } },
            summary: { type: 'string' },
            priority: { type: 'string', enum: ['alta', 'media', 'baixa'] },
            priority_justification: { type: 'string' },
            next_action: { type: 'string' },
            recommended_property_ids: { type: 'array', items: { type: 'string' } },
            suggested_reply: { type: 'string' },
          },
          required: [
            'intent',
            'budget_min',
            'budget_max',
            'desired_neighborhoods',
            'desired_city',
            'property_type',
            'bedrooms',
            'payment_method',
            'timeline',
            'objections',
            'missing_info',
            'summary',
            'priority',
            'priority_justification',
            'next_action',
            'recommended_property_ids',
            'suggested_reply',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) throw new Error('Resposta vazia do modelo Gemini.');

    const parsedJson = JSON.parse(rawText);
    const validated = AnalysisResponseSchema.safeParse(parsedJson);
    if (!validated.success) throw new Error('JSON retornado inválido.');

    return {
      engine: 'gemini',
      model_name: GEMINI_MODEL,
      notice: 'Análise realizada via Gemini no servidor.',
      analysis: {
        ...validated.data,
        recommended_property_ids: validated.data.recommended_property_ids.filter((id) =>
          validAvailableIds.has(id)
        ),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha temporária';
    const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(message);
    return {
      engine: 'demo_fallback',
      model_name: 'Simulação contextual local',
      notice: isQuota
        ? 'Limite da API Gemini atingido. Exibindo simulação contextual local.'
        : 'Serviço Gemini indisponível nesta requisição. Exibindo simulação contextual local.',
      analysis: runContextualDemoAnalysis(
        params.leadName,
        params.messages,
        params.properties,
        params.tone
      ),
    };
  }
}

async function sendMetaGraphMessage(
  channel: MetaChannel,
  recipientId: string,
  text: string,
  sessionId?: string
): Promise<{ ok: boolean; note: string }> {
  const session = getMetaSession(sessionId);
  const account = session?.accounts[channel] ?? getAnyConnectedAccount(channel);

  if (!account?.accessToken) {
    return {
      ok: false,
      note:
        channel === 'instagram'
          ? 'Instagram ainda não está conectado via OAuth neste servidor.'
          : 'WhatsApp Business ainda não está conectado via OAuth neste servidor.',
    };
  }

  try {
    if (channel === 'whatsapp') {
      const phoneId = account.phoneNumberId;
      if (!phoneId) {
        return {
          ok: false,
          note: 'Conta WhatsApp conectada, mas nenhum Phone Number ID foi localizado para disparo.',
        };
      }
      const resp = await fetch(
        `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(phoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${account.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: recipientId,
            type: 'text',
            text: { body: text },
          }),
        }
      );
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return {
          ok: false,
          note: `Meta WhatsApp API retornou HTTP ${resp.status}. ${errText.slice(0, 140)}`,
        };
      }
      return { ok: true, note: 'Mensagem enviada via WhatsApp Business Cloud API.' };
    }

    // Instagram Messaging
    const targetPage = account.pageId || 'me';
    const resp = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(targetPage)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${account.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: { text },
        }),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ok: false,
        note: `Meta Instagram API retornou HTTP ${resp.status}. ${errText.slice(0, 140)}`,
      };
    }
    return { ok: true, note: 'Direct enviado via Instagram Messaging API.' };
  } catch (err) {
    return {
      ok: false,
      note: err instanceof Error ? err.message : 'Erro de rede ao enviar via Meta Graph API.',
    };
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: hasUsableApiKey(),
    metaConfigured: hasMetaConfig(),
    webhookVerifyConfigured: Boolean(process.env['META_WEBHOOK_VERIFY_TOKEN']?.trim()),
    model: GEMINI_MODEL,
  });
});

// Server-side AI analysis
app.post('/api/ai/analyze', async (req, res) => {
  const parsedBody = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      error: 'Dados inválidos enviados para análise.',
      details: parsedBody.error.flatten(),
    });
    return;
  }
  const result = await generateCopilotAnalysis(parsedBody.data);
  res.json(result);
});

// 1. Meta OAuth URL generator (Instagram & WhatsApp)
app.get('/api/auth/meta/url', (req, res) => {
  const rawChannel = req.query['channel'];
  const channel: MetaChannel = rawChannel === 'whatsapp' ? 'whatsapp' : 'instagram';
  const clientId = process.env['META_APP_ID']?.trim();
  const clientSecret = process.env['META_APP_SECRET']?.trim();

  if (!clientId || !clientSecret) {
    res.status(400).json({
      error:
        'META_APP_ID e META_APP_SECRET ainda não estão configurados em Settings > Secrets.',
      needsSecrets: true,
    });
    return;
  }

  const { state, nonce } = createOAuthState(channel);
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: META_SCOPES[channel],
    state,
  });

  res.json({ url: `${META_AUTHORIZE_URL}?${params.toString()}`, channel });
});

// 2. Meta OAuth callback (register WITH and WITHOUT trailing slash)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const check = consumeOAuthState(state, stateNonce);
  if (error || !code || !check.valid || !check.channel) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackHtml(false, check.channel, error || 'Estado OAuth inválido ou expirado.')
      );
    return;
  }

  const channel = check.channel;
  try {
    const tokenParams = new URLSearchParams({
      client_id: process.env['META_APP_ID'] || '',
      client_secret: process.env['META_APP_SECRET'] || '',
      redirect_uri: getRedirectUri('/auth/callback'),
      code,
    });

    const tokenResp = await fetch(`${META_TOKEN_URL}?${tokenParams.toString()}`);
    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: { message?: string };
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error?.message || 'Falha ao trocar código Meta por token.');
    }

    let accountId = 'me';
    let accountName = channel === 'instagram' ? 'Conta Instagram' : 'Conta WhatsApp Business';
    let pageId: string | undefined;
    let phoneNumberId: string | undefined;

    try {
      const meResp = await fetch(
        `https://graph.facebook.com/${META_GRAPH_VERSION}/me?fields=id,name`,
        {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }
      );
      if (meResp.ok) {
        const meJson = (await meResp.json()) as { id?: string; name?: string };
        if (meJson.id) accountId = meJson.id;
        if (meJson.name) accountName = meJson.name;
      }

      if (channel === 'instagram') {
        const pagesResp = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/me/accounts?fields=id,name,instagram_business_account`,
          {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          }
        );
        if (pagesResp.ok) {
          const pagesJson = (await pagesResp.json()) as {
            data?: Array<{
              id: string;
              name: string;
              instagram_business_account?: { id: string };
            }>;
          };
          const matched = pagesJson.data?.find((p) => p.instagram_business_account?.id);
          if (matched) {
            pageId = matched.id;
            accountName = matched.name || accountName;
          }
        }
      } else {
        const wabaResp = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number}}`,
          {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          }
        );
        if (wabaResp.ok) {
          const wabaJson = (await wabaResp.json()) as {
            data?: Array<{
              owned_whatsapp_business_accounts?: {
                data?: Array<{
                  name?: string;
                  phone_numbers?: { data?: Array<{ id: string; display_phone_number?: string }> };
                }>;
              };
            }>;
          };
          const firstPhone =
            wabaJson.data?.[0]?.owned_whatsapp_business_accounts?.data?.[0]?.phone_numbers
              ?.data?.[0];
          if (firstPhone) {
            phoneNumberId = firstPhone.id;
            accountName = firstPhone.display_phone_number || accountName;
          }
        }
      }
    } catch {
      // Proceed with basic account metadata if secondary Graph lookup fails
    }

    const existingSid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const sessionId =
      existingSid && getMetaSession(existingSid)
        ? existingSid
        : crypto.randomBytes(32).toString('hex');

    saveMetaAccountToSession(sessionId, {
      channel,
      accessToken: tokenData.access_token,
      accountId,
      accountName,
      pageId,
      phoneNumberId,
      connectedAt: new Date().toISOString(),
    });

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.type('html').send(renderOAuthCallbackHtml(true, channel));
  } catch (err) {
    console.error('Meta OAuth callback error:', err);
    // Avoid 502/503/504 (intercepted by AI Studio Nginx warmup.html)
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, channel, 'Falha na troca de token com a Meta.'));
  }
});

// 3. Meta connection status (never exposes tokens to browser)
app.get('/api/auth/meta/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getMetaSession(sid);
  const ig = session?.accounts.instagram;
  const wa = session?.accounts.whatsapp;

  res.json({
    metaConfigured: hasMetaConfig(),
    webhookVerifyConfigured: Boolean(process.env['META_WEBHOOK_VERIFY_TOKEN']?.trim()),
    callbackUrl: getRedirectUri('/auth/callback'),
    webhookUrl: getRedirectUri('/api/webhooks/meta'),
    instagram: ig
      ? {
          connected: true,
          accountName: ig.accountName,
          accountId: ig.accountId,
          connectedAt: ig.connectedAt,
        }
      : { connected: false },
    whatsapp: wa
      ? {
          connected: true,
          accountName: wa.accountName,
          accountId: wa.accountId,
          phoneNumberId: wa.phoneNumberId ?? null,
          connectedAt: wa.connectedAt,
        }
      : { connected: false },
  });
});

// 4. Disconnect Meta channel (CSRF origin check enforced)
app.post('/api/auth/meta/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada.' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const rawChannel = req.body?.channel;
  const channel: MetaChannel | undefined =
    rawChannel === 'instagram' || rawChannel === 'whatsapp' ? rawChannel : undefined;

  removeMetaChannelFromSession(sid, channel);
  if (!channel) {
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  }
  res.json({ ok: true });
});

// 5. Automation rules (GET / POST)
app.get('/api/automation/rules', (_req, res) => {
  res.json({ rules: automationRules });
});

app.post('/api/automation/rules', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada.' });
    return;
  }
  const parsed = AutomationRuleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Regra de automação inválida.' });
    return;
  }
  const { channel, ...rule } = parsed.data;
  automationRules[channel] = rule;
  res.json({ ok: true, rules: automationRules });
});

// 6. Meta Webhook Verification (GET)
app.get('/api/webhooks/meta', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env['META_WEBHOOK_VERIFY_TOKEN']?.trim();

  if (
    mode === 'subscribe' &&
    typeof token === 'string' &&
    expectedToken &&
    safeCompareStrings(token, expectedToken) &&
    typeof challenge === 'string'
  ) {
    res.status(200).type('text/plain').send(challenge);
    return;
  }
  res.status(403).send('Forbidden');
});

// 7. Meta Webhook Incoming Messages Receiver (POST)
app.post('/api/webhooks/meta', async (req: Request & { rawBody?: Buffer }, res: Response) => {
  const appSecret = process.env['META_APP_SECRET']?.trim();
  if (appSecret && req.rawBody) {
    const sig = req.headers['x-hub-signature-256'];
    if (
      typeof sig !== 'string' ||
      !verifyMetaWebhookSignature(req.rawBody, sig, appSecret)
    ) {
      res.status(403).json({ error: 'Assinatura webhook inválida.' });
      return;
    }
  }

  // Acknowledge immediately to prevent Meta webhook retries
  res.status(200).json({ received: true });

  try {
    const body = req.body as {
      object?: string;
      entry?: Array<{
        messaging?: Array<{
          sender?: { id?: string };
          message?: { text?: string; is_echo?: boolean };
        }>;
        changes?: Array<{
          value?: {
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              from?: string;
              type?: string;
              text?: { body?: string };
            }>;
          };
        }>;
      }>;
    };

    const incomingItems: Array<{
      channel: 'whatsapp' | 'instagram';
      senderId: string;
      senderName: string;
      text: string;
    }> = [];

    for (const entry of body.entry ?? []) {
      // Instagram / Messenger format
      for (const m of entry.messaging ?? []) {
        if (m.message?.is_echo || !m.message?.text || !m.sender?.id) continue;
        incomingItems.push({
          channel: 'instagram',
          senderId: m.sender.id,
          senderName: `Instagram ${m.sender.id.slice(-4)}`,
          text: m.message.text.slice(0, 2000),
        });
      }

      // WhatsApp Cloud API format
      for (const change of entry.changes ?? []) {
        const contacts = change.value?.contacts ?? [];
        for (const msg of change.value?.messages ?? []) {
          if (msg.type !== 'text' || !msg.text?.body || !msg.from) continue;
          const contact = contacts.find((c) => c.wa_id === msg.from);
          incomingItems.push({
            channel: 'whatsapp',
            senderId: msg.from,
            senderName: contact?.profile?.name || `WhatsApp ${msg.from.slice(-4)}`,
            text: msg.text.body.slice(0, 2000),
          });
        }
      }
    }

    for (const item of incomingItems) {
      const rule = automationRules[item.channel];
      const aiResult = await generateCopilotAnalysis({
        leadName: item.senderName,
        tone: rule.tone,
        messages: [
          { sender: 'client', content: item.text, sent_at: new Date().toISOString() },
        ],
        properties: [],
      });

      let status: WebhookAutomationEvent['status'] = 'aguardando_aprovacao';
      let deliveryNote = 'Aguardando aprovação humana antes do envio.';

      if (rule.enabled && !rule.requireApproval) {
        const sent = await sendMetaGraphMessage(
          item.channel,
          item.senderId,
          aiResult.analysis.suggested_reply
        );
        if (sent.ok) {
          status = 'enviado_automaticamente';
          deliveryNote = sent.note;
        } else {
          status = 'erro_envio';
          deliveryNote = sent.note;
        }
      }

      pushWebhookEvent({
        id: `wh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        channel: item.channel,
        source: 'webhook_real',
        senderId: item.senderId,
        senderName: item.senderName,
        incomingText: item.text,
        receivedAt: new Date().toISOString(),
        aiSummary: aiResult.analysis.summary,
        aiReply: aiResult.analysis.suggested_reply,
        aiEngine: aiResult.engine,
        priority: aiResult.analysis.priority,
        recommendedPropertyIds: aiResult.analysis.recommended_property_ids,
        status,
        deliveryNote,
      });
    }
  } catch (err) {
    console.error('Webhook processing error:', err);
  }
});

// 8. List recent webhook & automation events
app.get('/api/webhooks/events', (_req, res) => {
  res.json({ events: webhookEvents });
});

// 9. Send approved reply via connected Meta channel (Origin CSRF check enforced)
app.post('/api/channels/reply', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada.' });
    return;
  }

  const parsed = SendChannelReplySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados de envio inválidos.' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const result = await sendMetaGraphMessage(
    parsed.data.channel,
    parsed.data.recipientId,
    parsed.data.text,
    sid
  );

  if (parsed.data.eventId) {
    const ev = webhookEvents.find((e) => e.id === parsed.data.eventId);
    if (ev) {
      ev.status = result.ok ? 'aprovado_enviado' : 'erro_envio';
      ev.deliveryNote = result.note;
      ev.aiReply = parsed.data.text;
    }
  }

  if (!result.ok) {
    res.status(409).json({ ok: false, error: result.note });
    return;
  }

  res.json({ ok: true, note: result.note });
});

// 10. Interactive end-to-end automation pipeline test (clearly marked as teste_fluxo)
app.post('/api/automation/test-incoming', async (req, res) => {
  const parsed = TestIncomingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos para teste de automação.' });
    return;
  }

  const { channel, senderName, senderId, text, properties } = parsed.data;
  const rule = automationRules[channel];
  const aiResult = await generateCopilotAnalysis({
    leadName: senderName,
    tone: rule.tone,
    messages: [{ sender: 'client', content: text, sent_at: new Date().toISOString() }],
    properties,
  });

  const event: WebhookAutomationEvent = {
    id: `test_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    channel,
    source: 'teste_fluxo',
    senderId,
    senderName,
    incomingText: text,
    receivedAt: new Date().toISOString(),
    aiSummary: aiResult.analysis.summary,
    aiReply: aiResult.analysis.suggested_reply,
    aiEngine: aiResult.engine,
    priority: aiResult.analysis.priority,
    recommendedPropertyIds: aiResult.analysis.recommended_property_ids,
    status: rule.enabled && !rule.requireApproval ? 'enviado_automaticamente' : 'aguardando_aprovacao',
    deliveryNote:
      rule.enabled && !rule.requireApproval
        ? 'Teste concluído: em produção, esta resposta seria enviada automaticamente ao canal.'
        : 'Teste concluído: resposta preparada e aguardando aprovação humana.',
  };

  pushWebhookEvent(event);
  res.json({ ok: true, event, notice: aiResult.notice });
});

// 11. Update status of an automation queue item (reject / mark sent)
app.post('/api/webhooks/events/status', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada.' });
    return;
  }
  const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId : '';
  const status = req.body?.status;
  if (
    !eventId ||
    !['aprovado_enviado', 'rejeitado', 'aguardando_aprovacao'].includes(status)
  ) {
    res.status(400).json({ error: 'Parâmetros inválidos.' });
    return;
  }
  const ev = webhookEvents.find((e) => e.id === eventId);
  if (!ev) {
    res.status(404).json({ error: 'Evento não encontrado.' });
    return;
  }
  ev.status = status;
  if (typeof req.body?.deliveryNote === 'string') {
    ev.deliveryNote = req.body.deliveryNote.slice(0, 300);
  }
  res.json({ ok: true, event: ev });
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Veyra server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Veyra server:', err);
  process.exit(1);
});
