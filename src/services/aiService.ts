import { z } from 'zod';
import {
  runContextualDemoAnalysis,
  type EngineMessageSummary,
  type EnginePropertySummary,
} from '../../shared/aiEngine';
import type { AiAnalysis, Message, Property, ToneOfVoice } from '../types';
import { createId } from '../utils/format';

const ApiAnalysisPayloadSchema = z.object({
  engine: z.enum(['gemini', 'demo_fallback']),
  model_name: z.string().min(1),
  notice: z.string().optional(),
  analysis: z.object({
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
  }),
});

export interface AnalyzeConversationInput {
  conversationId: string;
  leadId: string;
  leadName: string;
  messages: Message[];
  properties: Property[];
  tone: ToneOfVoice;
}

export async function analyzeConversationWithCopilot(
  input: AnalyzeConversationInput
): Promise<AiAnalysis> {
  // Never send real PII (phones/emails) to the AI endpoint; only fictional demo transcript & catalog
  const safeMessages: EngineMessageSummary[] = input.messages.map((m) => ({
    sender: m.sender,
    content: m.content,
    sent_at: m.sent_at,
  }));

  const safeProperties: EnginePropertySummary[] = input.properties.map((p) => ({
    id: p.id,
    code: p.code,
    title: p.title,
    neighborhood: p.neighborhood,
    city: p.city,
    transaction: p.transaction,
    price: p.price,
    area_m2: p.area_m2,
    bedrooms: p.bedrooms,
    parking_spots: p.parking_spots,
    type: p.type,
    availability: p.availability,
    near_beach: p.near_beach,
  }));

  const availableIds = new Set(
    input.properties.filter((p) => p.availability === 'disponivel').map((p) => p.id)
  );

  try {
    const response = await fetch('/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leadName: input.leadName.split(' ')[0],
        tone: input.tone,
        messages: safeMessages,
        properties: safeProperties,
      }),
    });

    if (!response.ok) {
      throw new Error(`Erro HTTP ${response.status} ao consultar servidor de IA.`);
    }

    const json = await response.json();
    const validated = ApiAnalysisPayloadSchema.safeParse(json);
    if (!validated.success) {
      throw new Error('Retorno da análise não está no formato estruturado esperado.');
    }

    return {
      id: createId('ana'),
      conversation_id: input.conversationId,
      lead_id: input.leadId,
      engine: validated.data.engine,
      model_name: validated.data.model_name,
      notice: validated.data.notice,
      ...validated.data.analysis,
      recommended_property_ids: validated.data.analysis.recommended_property_ids.filter((id) =>
        availableIds.has(id)
      ),
      analyzed_at: new Date().toISOString(),
    };
  } catch {
    // Explicit, transparent local demo fallback if backend is unreachable
    const fallback = runContextualDemoAnalysis(
      input.leadName,
      safeMessages,
      safeProperties,
      input.tone
    );
    return {
      id: createId('ana'),
      conversation_id: input.conversationId,
      lead_id: input.leadId,
      engine: 'demo_fallback',
      model_name: 'Simulação contextual local',
      notice:
        'Análise gerada em modo demonstrativo local (não foi possível conectar ao servidor Gemini).',
      ...fallback,
      analyzed_at: new Date().toISOString(),
    };
  }
}
