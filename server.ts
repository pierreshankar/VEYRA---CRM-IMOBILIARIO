import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  runContextualDemoAnalysis,
  type EngineAnalysisPayload,
  type EnginePropertySummary,
} from './shared/aiEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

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

const GEMINI_MODEL = 'gemini-helium';

function hasUsableApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

// Health check route (no secret exposure)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: hasUsableApiKey(),
    model: GEMINI_MODEL,
  });
});

app.post('/api/ai/analyze', async (req, res) => {
  const parsedBody = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      error: 'Dados inválidos enviados para análise.',
      details: parsedBody.error.flatten(),
    });
    return;
  }

  const { leadName, tone, messages, properties } = parsedBody.data;
  const availableProperties = properties.filter((p) => p.availability === 'disponivel');
  const validAvailableIds = new Set(availableProperties.map((p) => p.id));

  // If no Gemini key is configured, run transparent local demo fallback
  if (!hasUsableApiKey()) {
    const fallback = runContextualDemoAnalysis(leadName, messages, properties, tone);
    res.json({
      engine: 'demo_fallback',
      model_name: 'Simulação contextual local',
      notice:
        'Análise gerada em modo demonstrativo local (chave Gemini não configurada no servidor).',
      analysis: fallback,
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const catalogText = availableProperties
      .map(
        (p) =>
          `ID:${p.id} | ${p.code} | ${p.title} | ${p.neighborhood}, ${p.city} | ${p.transaction} | R$ ${p.price} | ${p.type} | ${p.bedrooms} quartos | ${p.area_m2}m² | ${p.parking_spots} vagas | próximo à praia: ${p.near_beach ? 'sim' : 'não'}`
      )
      .join('\n');

    const transcript = messages
      .filter((m) => m.sender !== 'system')
      .map((m) => `${m.sender === 'client' ? 'Cliente' : 'Corretor'}: ${m.content}`)
      .join('\n');

    const systemInstruction = `Você é o copiloto comercial da Veyra, um CRM imobiliário brasileiro em Salvador, Bahia.
Analise exclusivamente as mensagens fictícias da demonstração e retorne JSON estrito seguindo o schema.
Regras obrigatórias:
- Escreva tudo em português do Brasil, de forma profissional, objetiva e natural.
- Nunca invente imóveis, preços, disponibilidade, condições de financiamento ou características pessoais.
- Recomende APENAS IDs presentes no catálogo DISPONÍVEL fornecido. Se nenhum imóvel for compatível, retorne lista vazia em recommended_property_ids e explique isso na resposta sugerida.
- Classifique priority (alta, media ou baixa) com justificativa baseada exclusivamente nas informações explicitamente fornecidas pelo cliente. Não presuma capacidade financeira.
- Na suggested_reply, use tom ${tone}, seja natural e comercial, sem repetir perguntas já feitas pelo corretor ou já respondidas pelo cliente.
- Se faltarem informações, faça no máximo 1 ou 2 perguntas objetivas ou proponha encaminhar para atendimento humano.`;

    const promptInput = `Nome fictício do cliente: ${leadName.split(' ')[0]}

HISTÓRICO DA CONVERSA:
${transcript}

CATÁLOGO DE IMÓVEIS DISPONÍVEIS (somente estes podem ser recomendados):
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
    if (!rawText) {
      throw new Error('Resposta vazia do modelo Gemini.');
    }

    const parsedJson = JSON.parse(rawText);
    const validated = AnalysisResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error('Estrutura JSON retornada não passou na validação.');
    }

    // Strict guard: strip any property IDs that are not genuinely available
    const safeAnalysis: EngineAnalysisPayload = {
      ...validated.data,
      recommended_property_ids: validated.data.recommended_property_ids.filter((id) =>
        validAvailableIds.has(id)
      ),
    };

    res.json({
      engine: 'gemini',
      model_name: GEMINI_MODEL,
      notice: 'Análise realizada via Gemini no servidor (dados fictícios da demonstração).',
      analysis: safeAnalysis,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha temporária na API Gemini';
    const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(message);
    const notice = isQuota
      ? 'Limite da API Gemini atingido no momento. Exibindo simulação contextual em modo demonstrativo local.'
      : 'Serviço Gemini indisponível nesta requisição. Exibindo simulação contextual em modo demonstrativo local.';

    const fallback = runContextualDemoAnalysis(
      leadName,
      messages,
      properties as EnginePropertySummary[],
      tone
    );

    res.json({
      engine: 'demo_fallback',
      model_name: 'Simulação contextual local',
      notice,
      analysis: fallback,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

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
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Veyra server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Veyra server:', err);
  process.exit(1);
});
