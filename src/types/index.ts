export type IntentType = 'comprar' | 'alugar' | 'vender' | 'anunciar' | 'indefinido';

export type PriorityLevel = 'alta' | 'media' | 'baixa';

export type LeadStage =
  | 'novo_lead'
  | 'em_atendimento'
  | 'qualificado'
  | 'visita_agendada'
  | 'proposta_enviada'
  | 'em_negociacao'
  | 'fechado';

export type PropertyType =
  | 'Apartamento'
  | 'Casa'
  | 'Cobertura'
  | 'Studio'
  | 'Sala Comercial';

export type TransactionType = 'venda' | 'aluguel';

export type PropertyAvailability =
  | 'disponivel'
  | 'reservado'
  | 'vendido'
  | 'alugado';

export type AppointmentStatus = 'agendada' | 'concluida' | 'cancelada';

export type FollowUpStatus = 'pendente' | 'concluida' | 'adiada' | 'descartada';

export type ToneOfVoice = 'consultivo' | 'objetivo' | 'acolhedor' | 'formal';

export type AiOperatingMode = 'manual' | 'assistido' | 'automatico_demo';

export type AnalysisEngine = 'gemini' | 'demo_fallback';

// Supabase-ready schema interfaces
export interface Organization {
  id: string;
  name: string;
  city: string;
  state: string;
  creci: string;
  phone: string;
  email: string;
  created_at: string;
}

export interface Profile {
  id: string;
  organization_id: string;
  name: string;
  role: 'Corretor' | 'Gestor' | 'Especialista Locação';
  email: string;
  phone: string;
  creci: string;
  avatar_initials: string;
}

export interface Lead {
  id: string;
  organization_id: string;
  assigned_profile_id: string;
  name: string;
  phone: string;
  email?: string;
  origin: string;
  stage: LeadStage;
  interest: IntentType;
  budget_min: number | null;
  budget_max: number | null;
  desired_neighborhoods: string[];
  desired_city: string;
  property_type: PropertyType | null;
  bedrooms_min: number | null;
  payment_method: string | null;
  timeline: string | null;
  notes: string;
  priority: PriorityLevel;
  last_contact_at: string;
  created_at: string;
}

export interface Property {
  id: string;
  organization_id: string;
  code: string;
  title: string;
  description: string;
  neighborhood: string;
  city: string;
  state: string;
  transaction: TransactionType;
  price: number;
  condo_fee: number | null;
  iptu: number | null;
  area_m2: number;
  bedrooms: number;
  suites: number;
  bathrooms: number;
  parking_spots: number;
  type: PropertyType;
  availability: PropertyAvailability;
  near_beach: boolean;
  features: string[];
  image_url: string;
  image_alt: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  organization_id: string;
  lead_id: string;
  channel: 'WhatsApp (Simulado)' | 'WhatsApp' | 'Portal Imobiliário' | 'Site Veyra' | 'Instagram' | 'Gmail';
  unread_count: number;
  status: 'aberta' | 'aguardando_cliente' | 'aguardando_corretor' | 'encerrada';
  auto_mode: boolean;
  last_message_at: string;
  last_message_preview: string;
  is_real_channel?: boolean;
  external_thread_id?: string;
  external_sender_email?: string;
  external_subject?: string;
  external_message_id_header?: string;
  external_recipient_id?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender: 'client' | 'broker' | 'system';
  sender_name: string;
  content: string;
  sent_at: string;
  simulated: boolean;
  generated_by_ai?: boolean;
}

export interface AiAnalysis {
  id: string;
  conversation_id: string;
  lead_id: string;
  engine: AnalysisEngine;
  model_name: string;
  notice?: string;
  intent: IntentType;
  budget_min: number | null;
  budget_max: number | null;
  desired_neighborhoods: string[];
  desired_city: string | null;
  property_type: PropertyType | null;
  bedrooms: number | null;
  payment_method: string | null;
  timeline: string | null;
  objections: string[];
  missing_info: string[];
  summary: string;
  priority: PriorityLevel;
  priority_justification: string;
  next_action: string;
  recommended_property_ids: string[];
  suggested_reply: string;
  analyzed_at: string;
}

export interface Appointment {
  id: string;
  organization_id: string;
  lead_id: string;
  property_id: string;
  assigned_profile_id: string;
  title: string;
  scheduled_at: string;
  duration_minutes: number;
  status: AppointmentStatus;
  notes: string;
  created_at: string;
}

export interface FollowUp {
  id: string;
  organization_id: string;
  lead_id: string;
  conversation_id?: string;
  reason: string;
  suggested_message: string;
  hours_since_contact: number;
  priority: PriorityLevel;
  status: FollowUpStatus;
  due_date: string;
  created_at: string;
}

export interface WorkspaceSettings {
  organization_name: string;
  creci: string;
  city: string;
  state: string;
  active_profile_id: string;
  tone_of_voice: ToneOfVoice;
  ai_mode: AiOperatingMode;
  require_human_approval: boolean;
  max_auto_replies_per_conversation: number;
  business_hours_only: boolean;
  notify_high_intent: boolean;
  whatsapp_connected: false; // Strictly false in this pilot
}

export interface VeyraDatabase {
  organization: Organization;
  profiles: Profile[];
  leads: Lead[];
  properties: Property[];
  conversations: Conversation[];
  messages: Message[];
  ai_analyses: AiAnalysis[];
  appointments: Appointment[];
  follow_ups: FollowUp[];
  settings: WorkspaceSettings;
}

export type AppPage =
  | 'dashboard'
  | 'inbox'
  | 'channels'
  | 'clients'
  | 'funnel'
  | 'properties'
  | 'smart-match'
  | 'agenda'
  | 'follow-ups'
  | 'settings';

export interface SmartMatchResult {
  property: Property;
  score: number;
  reasons: string[];
  gaps: string[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  novo_lead: 'Novo lead',
  em_atendimento: 'Em atendimento',
  qualificado: 'Qualificado',
  visita_agendada: 'Visita agendada',
  proposta_enviada: 'Proposta enviada',
  em_negociacao: 'Em negociação',
  fechado: 'Fechado',
};

export const LEAD_STAGES_ORDER: LeadStage[] = [
  'novo_lead',
  'em_atendimento',
  'qualificado',
  'visita_agendada',
  'proposta_enviada',
  'em_negociacao',
  'fechado',
];

export const INTENT_LABELS: Record<IntentType, string> = {
  comprar: 'Comprar',
  alugar: 'Alugar',
  vender: 'Vender',
  anunciar: 'Anunciar imóvel',
  indefinido: 'A definir',
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  alta: 'Alta intenção',
  media: 'Média intenção',
  baixa: 'Baixa intenção',
};

export const AVAILABILITY_LABELS: Record<PropertyAvailability, string> = {
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
  alugado: 'Alugado',
};
