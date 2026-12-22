import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { veyraRepository } from '../repositories/veyraRepository';
import { analyzeConversationWithCopilot } from '../services/aiService';
import type {
  AiAnalysis,
  AppPage,
  Appointment,
  AppointmentStatus,
  FollowUpStatus,
  Lead,
  LeadStage,
  Message,
  Property,
  ToastMessage,
  VeyraDatabase,
  WorkspaceSettings,
} from '../types';
import { createId } from '../utils/format';

interface VeyraContextValue {
  db: VeyraDatabase;
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  selectedConversationId: string | null;
  setSelectedConversationId: (id: string | null) => void;
  selectedLeadIdForDrawer: string | null;
  setSelectedLeadIdForDrawer: (id: string | null) => void;
  smartMatchLeadId: string | null;
  openSmartMatchForLead: (leadId: string) => void;
  openConversationForLead: (leadId: string) => void;
  analyzingConversationId: string | null;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Leads CRUD & Stage
  addLead: (lead: Omit<Lead, 'id' | 'organization_id' | 'created_at' | 'last_contact_at'>) => Lead;
  updateLead: (id: string, patch: Partial<Lead>) => void;
  deleteLead: (id: string) => void;
  moveLeadStage: (id: string, stage: LeadStage) => void;

  // Properties CRUD
  addProperty: (prop: Omit<Property, 'id' | 'organization_id' | 'created_at'>) => Property;
  updateProperty: (id: string, patch: Partial<Property>) => void;
  deleteProperty: (id: string) => void;

  // Conversations & Messages
  markConversationRead: (conversationId: string) => void;
  toggleConversationAutoMode: (conversationId: string) => void;
  sendMessage: (
    conversationId: string,
    content: string,
    sender: 'client' | 'broker',
    generatedByAi?: boolean
  ) => Message | null;
  analyzeConversation: (conversationId: string) => Promise<AiAnalysis | null>;

  // Appointments
  addAppointment: (apt: Omit<Appointment, 'id' | 'organization_id' | 'created_at'>) => Appointment;
  updateAppointment: (id: string, patch: Partial<Appointment>) => void;
  setAppointmentStatus: (id: string, status: AppointmentStatus) => void;
  deleteAppointment: (id: string) => void;

  // Follow-ups
  setFollowUpStatus: (id: string, status: FollowUpStatus) => void;
  snoozeFollowUp: (id: string, hours: number) => void;

  // Settings & Demo Reset
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  resetDemoData: () => void;
}

const VeyraContext = createContext<VeyraContextValue | null>(null);

export function VeyraProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<VeyraDatabase>(() => veyraRepository.load());
  const [activePage, setActivePage] = useState<AppPage>('inbox');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(() => {
    const initial = veyraRepository.load();
    return initial.conversations[0]?.id ?? null;
  });
  const [selectedLeadIdForDrawer, setSelectedLeadIdForDrawer] = useState<string | null>(null);
  const [smartMatchLeadId, setSmartMatchLeadId] = useState<string | null>(null);
  const [analyzingConversationId, setAnalyzingConversationId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    veyraRepository.save(db);
  }, [db]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const openSmartMatchForLead = useCallback((leadId: string) => {
    setSmartMatchLeadId(leadId);
    setActivePage('smart-match');
  }, []);

  const openConversationForLead = useCallback(
    (leadId: string) => {
      const existing = db.conversations.find((c) => c.lead_id === leadId);
      if (existing) {
        setSelectedConversationId(existing.id);
        setActivePage('inbox');
        return;
      }
      const now = new Date().toISOString();
      const newConvId = createId('conv');
      setDb((prev) => ({
        ...prev,
        conversations: [
          {
            id: newConvId,
            organization_id: prev.organization.id,
            lead_id: leadId,
            channel: 'WhatsApp (Simulado)',
            unread_count: 0,
            status: 'aberta',
            auto_mode: false,
            last_message_at: now,
            last_message_preview: 'Conversa iniciada manualmente pelo corretor.',
          },
          ...prev.conversations,
        ],
      }));
      setSelectedConversationId(newConvId);
      setActivePage('inbox');
    },
    [db.conversations]
  );

  const addLead = useCallback(
    (leadInput: Omit<Lead, 'id' | 'organization_id' | 'created_at' | 'last_contact_at'>): Lead => {
      const now = new Date().toISOString();
      const created: Lead = {
        ...leadInput,
        id: createId('lead'),
        organization_id: db.organization.id,
        created_at: now,
        last_contact_at: now,
      };
      setDb((prev) => ({
        ...prev,
        leads: [created, ...prev.leads],
      }));
      pushToast({
        type: 'success',
        title: 'Cliente cadastrado',
        description: `${created.name} foi adicionado ao CRM.`,
      });
      return created;
    },
    [db.organization.id, pushToast]
  );

  const updateLead = useCallback(
    (id: string, patch: Partial<Lead>) => {
      setDb((prev) => ({
        ...prev,
        leads: prev.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }));
      pushToast({
        type: 'success',
        title: 'Cliente atualizado',
      });
    },
    [pushToast]
  );

  const deleteLead = useCallback(
    (id: string) => {
      setDb((prev) => {
        const convIdsToRemove = new Set(
          prev.conversations.filter((c) => c.lead_id === id).map((c) => c.id)
        );
        return {
          ...prev,
          leads: prev.leads.filter((l) => l.id !== id),
          conversations: prev.conversations.filter((c) => c.lead_id !== id),
          messages: prev.messages.filter((m) => !convIdsToRemove.has(m.conversation_id)),
          ai_analyses: prev.ai_analyses.filter((a) => a.lead_id !== id),
          appointments: prev.appointments.filter((a) => a.lead_id !== id),
          follow_ups: prev.follow_ups.filter((f) => f.lead_id !== id),
        };
      });
      if (selectedLeadIdForDrawer === id) setSelectedLeadIdForDrawer(null);
      pushToast({
        type: 'info',
        title: 'Cliente removido do CRM',
      });
    },
    [pushToast, selectedLeadIdForDrawer]
  );

  const moveLeadStage = useCallback(
    (id: string, stage: LeadStage) => {
      setDb((prev) => ({
        ...prev,
        leads: prev.leads.map((l) =>
          l.id === id ? { ...l, stage, last_contact_at: new Date().toISOString() } : l
        ),
      }));
      pushToast({
        type: 'success',
        title: 'Estágio atualizado',
        description: 'CRM e dashboard foram sincronizados.',
      });
    },
    [pushToast]
  );

  const addProperty = useCallback(
    (propInput: Omit<Property, 'id' | 'organization_id' | 'created_at'>): Property => {
      const created: Property = {
        ...propInput,
        id: createId('prop'),
        organization_id: db.organization.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        properties: [created, ...prev.properties],
      }));
      pushToast({
        type: 'success',
        title: 'Imóvel cadastrado',
        description: `${created.code} — ${created.title}`,
      });
      return created;
    },
    [db.organization.id, pushToast]
  );

  const updateProperty = useCallback(
    (id: string, patch: Partial<Property>) => {
      setDb((prev) => ({
        ...prev,
        properties: prev.properties.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
      pushToast({
        type: 'success',
        title: 'Imóvel atualizado',
      });
    },
    [pushToast]
  );

  const deleteProperty = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        properties: prev.properties.filter((p) => p.id !== id),
      }));
      pushToast({
        type: 'info',
        title: 'Imóvel removido do catálogo',
      });
    },
    [pushToast]
  );

  const markConversationRead = useCallback((conversationId: string) => {
    setDb((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId ? { ...c, unread_count: 0 } : c
      ),
    }));
  }, []);

  const toggleConversationAutoMode = useCallback(
    (conversationId: string) => {
      setDb((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === conversationId ? { ...c, auto_mode: !c.auto_mode } : c
        ),
      }));
      pushToast({
        type: 'info',
        title: 'Modo de atendimento alternado',
        description: 'Nenhuma mensagem real é disparada neste piloto.',
      });
    },
    [pushToast]
  );

  const analyzeConversation = useCallback(
    async (conversationId: string): Promise<AiAnalysis | null> => {
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return null;
      const lead = db.leads.find((l) => l.id === conv.lead_id);
      if (!lead) return null;
      const convMessages = db.messages
        .filter((m) => m.conversation_id === conversationId)
        .sort((a, b) => a.sent_at.localeCompare(b.sent_at));

      if (convMessages.length === 0) {
        pushToast({
          type: 'error',
          title: 'Sem mensagens para analisar',
          description: 'Adicione ou simule uma mensagem antes de executar o copiloto.',
        });
        return null;
      }

      setAnalyzingConversationId(conversationId);
      try {
        const result = await analyzeConversationWithCopilot({
          conversationId,
          leadId: lead.id,
          leadName: lead.name,
          messages: convMessages,
          properties: db.properties,
          tone: db.settings.tone_of_voice,
        });

        setDb((prev) => {
          const otherAnalyses = prev.ai_analyses.filter(
            (a) => a.conversation_id !== conversationId
          );
          const updatedLeads = prev.leads.map((l) => {
            if (l.id !== lead.id) return l;
            return {
              ...l,
              interest: result.intent !== 'indefinido' ? result.intent : l.interest,
              budget_min: result.budget_min ?? l.budget_min,
              budget_max: result.budget_max ?? l.budget_max,
              desired_neighborhoods:
                result.desired_neighborhoods.length > 0
                  ? result.desired_neighborhoods
                  : l.desired_neighborhoods,
              desired_city: result.desired_city ?? l.desired_city,
              property_type: result.property_type ?? l.property_type,
              bedrooms_min: result.bedrooms ?? l.bedrooms_min,
              payment_method: result.payment_method ?? l.payment_method,
              timeline: result.timeline ?? l.timeline,
              priority: result.priority,
            };
          });
          return {
            ...prev,
            ai_analyses: [result, ...otherAnalyses],
            leads: updatedLeads,
          };
        });

        pushToast({
          type: 'success',
          title:
            result.engine === 'gemini'
              ? 'Análise concluída via Gemini'
              : 'Análise concluída (modo demonstrativo)',
          description: `${result.recommended_property_ids.length} imóvel(is) compatível(is) identificado(s).`,
        });

        return result;
      } finally {
        setAnalyzingConversationId(null);
      }
    },
    [db.conversations, db.leads, db.messages, db.properties, db.settings.tone_of_voice, pushToast]
  );

  const sendMessage = useCallback(
    (
      conversationId: string,
      content: string,
      sender: 'client' | 'broker',
      generatedByAi = false
    ): Message | null => {
      const trimmed = content.trim();
      if (!trimmed) return null;
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return null;
      const lead = db.leads.find((l) => l.id === conv.lead_id);
      const activeProfile =
        db.profiles.find((p) => p.id === db.settings.active_profile_id) ?? db.profiles[0];

      const now = new Date().toISOString();
      const newMsg: Message = {
        id: createId('msg'),
        conversation_id: conversationId,
        sender,
        sender_name: sender === 'client' ? (lead?.name ?? 'Cliente') : (activeProfile?.name ?? 'Corretor'),
        content: trimmed,
        sent_at: now,
        simulated: true,
        generated_by_ai: generatedByAi,
      };

      setDb((prev) => ({
        ...prev,
        messages: [...prev.messages, newMsg],
        conversations: prev.conversations.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                last_message_at: now,
                last_message_preview: trimmed,
                unread_count: sender === 'client' ? c.unread_count + 1 : 0,
                status: sender === 'client' ? 'aguardando_corretor' : 'aguardando_cliente',
              }
            : c
        ),
        leads: prev.leads.map((l) =>
          l.id === conv.lead_id ? { ...l, last_contact_at: now } : l
        ),
      }));

      pushToast({
        type: 'success',
        title:
          sender === 'client'
            ? 'Mensagem recebida simulada'
            : 'Resposta registrada (simulada)',
        description:
          sender === 'broker'
            ? 'Envio registrado apenas localmente neste piloto.'
            : 'Clique em "Analisar com IA" para atualizar recomendações.',
      });

      return newMsg;
    },
    [db.conversations, db.leads, db.profiles, db.settings.active_profile_id, pushToast]
  );

  const addAppointment = useCallback(
    (aptInput: Omit<Appointment, 'id' | 'organization_id' | 'created_at'>): Appointment => {
      const created: Appointment = {
        ...aptInput,
        id: createId('apt'),
        organization_id: db.organization.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        appointments: [...prev.appointments, created].sort((a, b) =>
          a.scheduled_at.localeCompare(b.scheduled_at)
        ),
        leads: prev.leads.map((l) =>
          l.id === aptInput.lead_id &&
          (l.stage === 'novo_lead' || l.stage === 'em_atendimento' || l.stage === 'qualificado')
            ? { ...l, stage: 'visita_agendada' }
            : l
        ),
      }));
      pushToast({
        type: 'success',
        title: 'Visita agendada',
        description: created.title,
      });
      return created;
    },
    [db.organization.id, pushToast]
  );

  const updateAppointment = useCallback(
    (id: string, patch: Partial<Appointment>) => {
      setDb((prev) => ({
        ...prev,
        appointments: prev.appointments
          .map((a) => (a.id === id ? { ...a, ...patch } : a))
          .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)),
      }));
      pushToast({ type: 'success', title: 'Compromisso atualizado' });
    },
    [pushToast]
  );

  const setAppointmentStatus = useCallback(
    (id: string, status: AppointmentStatus) => {
      setDb((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status } : a)),
      }));
      pushToast({
        type: 'info',
        title:
          status === 'concluida'
            ? 'Visita marcada como concluída'
            : status === 'cancelada'
              ? 'Visita cancelada'
              : 'Visita reativada',
      });
    },
    [pushToast]
  );

  const deleteAppointment = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        appointments: prev.appointments.filter((a) => a.id !== id),
      }));
      pushToast({ type: 'info', title: 'Compromisso removido' });
    },
    [pushToast]
  );

  const setFollowUpStatus = useCallback(
    (id: string, status: FollowUpStatus) => {
      setDb((prev) => ({
        ...prev,
        follow_ups: prev.follow_ups.map((f) => (f.id === id ? { ...f, status } : f)),
      }));
      pushToast({
        type: 'success',
        title:
          status === 'concluida'
            ? 'Follow-up concluído'
            : status === 'descartada'
              ? 'Follow-up descartado'
              : 'Status atualizado',
      });
    },
    [pushToast]
  );

  const snoozeFollowUp = useCallback(
    (id: string, hours: number) => {
      const nextDate = new Date(Date.now() + hours * 3600_000).toISOString();
      setDb((prev) => ({
        ...prev,
        follow_ups: prev.follow_ups.map((f) =>
          f.id === id ? { ...f, status: 'adiada', due_date: nextDate } : f
        ),
      }));
      pushToast({
        type: 'info',
        title: `Follow-up adiado por ${hours}h`,
      });
    },
    [pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch, whatsapp_connected: false },
      }));
      pushToast({
        type: 'success',
        title: 'Configurações salvas',
      });
    },
    [pushToast]
  );

  const resetDemoData = useCallback(() => {
    const fresh = veyraRepository.reset();
    setDb(fresh);
    setSelectedConversationId(fresh.conversations[0]?.id ?? null);
    setSelectedLeadIdForDrawer(null);
    pushToast({
      type: 'info',
      title: 'Dados de demonstração restaurados',
    });
  }, [pushToast]);

  const value = useMemo<VeyraContextValue>(
    () => ({
      db,
      activePage,
      setActivePage,
      selectedConversationId,
      setSelectedConversationId,
      selectedLeadIdForDrawer,
      setSelectedLeadIdForDrawer,
      smartMatchLeadId,
      openSmartMatchForLead,
      openConversationForLead,
      analyzingConversationId,
      toasts,
      dismissToast,
      pushToast,
      addLead,
      updateLead,
      deleteLead,
      moveLeadStage,
      addProperty,
      updateProperty,
      deleteProperty,
      markConversationRead,
      toggleConversationAutoMode,
      sendMessage,
      analyzeConversation,
      addAppointment,
      updateAppointment,
      setAppointmentStatus,
      deleteAppointment,
      setFollowUpStatus,
      snoozeFollowUp,
      updateSettings,
      resetDemoData,
    }),
    [
      db,
      activePage,
      selectedConversationId,
      selectedLeadIdForDrawer,
      smartMatchLeadId,
      openSmartMatchForLead,
      openConversationForLead,
      analyzingConversationId,
      toasts,
      dismissToast,
      pushToast,
      addLead,
      updateLead,
      deleteLead,
      moveLeadStage,
      addProperty,
      updateProperty,
      deleteProperty,
      markConversationRead,
      toggleConversationAutoMode,
      sendMessage,
      analyzeConversation,
      addAppointment,
      updateAppointment,
      setAppointmentStatus,
      deleteAppointment,
      setFollowUpStatus,
      snoozeFollowUp,
      updateSettings,
      resetDemoData,
    ]
  );

  return <VeyraContext.Provider value={value}>{children}</VeyraContext.Provider>;
}

export function useVeyraStore(): VeyraContextValue {
  const ctx = useContext(VeyraContext);
  if (!ctx) {
    throw new Error('useVeyraStore deve ser utilizado dentro de VeyraProvider.');
  }
  return ctx;
}
