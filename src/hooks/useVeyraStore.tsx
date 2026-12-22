import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import { veyraRepository } from '../repositories/veyraRepository';
import { analyzeConversationWithCopilot } from '../services/aiService';
import {
  GmailAuthError,
  fetchRecentGmailMessages,
  sendGmailReply,
} from '../services/gmailService';
import {
  clearGoogleAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from '../services/googleAuth';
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

  // Google Auth & Live Gmail
  googleUser: User | null;
  hasGoogleToken: boolean;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  handleGoogleSignIn: () => Promise<void>;
  handleGoogleSignOut: () => Promise<void>;
  isSyncingGmail: boolean;
  gmailError: string | null;
  lastGmailSyncAt: string | null;
  syncedGmailCount: number;
  syncGmailInbox: (autoAnalyze?: boolean) => Promise<number>;
  sendRealGmailMessage: (params: {
    conversationId: string;
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
    generatedByAi?: boolean;
  }) => Promise<boolean>;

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
  const [activePage, setActivePage] = useState<AppPage>('channels');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(() => {
    const initial = veyraRepository.load();
    return initial.conversations[0]?.id ?? null;
  });
  const [selectedLeadIdForDrawer, setSelectedLeadIdForDrawer] = useState<string | null>(null);
  const [smartMatchLeadId, setSmartMatchLeadId] = useState<string | null>(null);
  const [analyzingConversationId, setAnalyzingConversationId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Google Auth state (access token kept strictly in React memory + module memory, never localStorage)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Live Gmail sync state
  const [isSyncingGmail, setIsSyncingGmail] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [lastGmailSyncAt, setLastGmailSyncAt] = useState<string | null>(null);
  const [syncedGmailCount, setSyncedGmailCount] = useState(0);

  useEffect(() => {
    veyraRepository.save(db);
  }, [db]);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, accessToken) => {
        setGoogleUser(signedInUser);
        setGoogleToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        setAuthNotice(null);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setGoogleToken(result.accessToken);
      setNeedsAuth(false);
      setGmailError(null);
      pushToast({
        type: 'success',
        title: 'Conta Google conectada',
        description: result.user.email ?? 'Acesso ao Gmail habilitado nesta sessão.',
      });
    } catch (err) {
      const msg =
        err instanceof Error && /popup/i.test(err.message)
          ? 'O login foi cancelado ou bloqueado pelo navegador. Permita pop-ups e tente novamente.'
          : 'Não foi possível concluir o login com Google. Tente novamente.';
      setAuthNotice(msg);
      pushToast({ type: 'error', title: 'Falha no login Google', description: msg });
    } finally {
      setIsSigningIn(false);
    }
  }, [pushToast]);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await googleSignOut();
      setGoogleUser(null);
      setGoogleToken(null);
      setNeedsAuth(true);
      setGmailError(null);
      setLastGmailSyncAt(null);
      setSyncedGmailCount(0);
      pushToast({
        type: 'info',
        title: 'Conta desconectada',
        description: 'Entre com outro perfil Google quando desejar.',
      });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao sair da conta Google' });
    }
  }, [pushToast]);

  const syncGmailInbox = useCallback(
    async (autoAnalyze = false): Promise<number> => {
      if (!googleToken) {
        setGmailError('Conecte sua conta Google para sincronizar o Gmail.');
        setNeedsAuth(true);
        return 0;
      }

      setIsSyncingGmail(true);
      setGmailError(null);
      try {
        const items = await fetchRecentGmailMessages(googleToken, 10);
        setLastGmailSyncAt(new Date().toISOString());
        setSyncedGmailCount(items.length);

        if (items.length === 0) {
          pushToast({
            type: 'info',
            title: 'Caixa de entrada vazia',
            description: 'Nenhuma mensagem recente encontrada no Gmail.',
          });
          return 0;
        }

        const newlyImportedConvIds: Array<{
          convId: string;
          leadId: string;
          leadName: string;
          text: string;
        }> = [];

        setDb((prev) => {
          const leads = [...prev.leads];
          const conversations = [...prev.conversations];
          const messages = [...prev.messages];

          for (const gm of items) {
            const msgId = `gm_msg_${gm.id}`;
            if (messages.some((m) => m.id === msgId)) {
              continue;
            }

            let lead = leads.find(
              (l) => l.email && l.email.toLowerCase() === gm.fromEmail.toLowerCase()
            );
            if (!lead) {
              lead = {
                id: `gm_lead_${gm.fromEmail.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 32)}`,
                organization_id: prev.organization.id,
                assigned_profile_id: prev.settings.active_profile_id || prev.profiles[0]?.id || '',
                name: gm.fromName,
                phone: 'Via e-mail',
                email: gm.fromEmail,
                origin: 'Gmail',
                stage: 'novo_lead',
                interest: 'indefinido',
                budget_min: null,
                budget_max: null,
                desired_neighborhoods: [],
                desired_city: 'Salvador',
                property_type: null,
                bedrooms_min: null,
                payment_method: null,
                timeline: null,
                notes: `Contato sincronizado via Gmail (${gm.subject}).`,
                priority: 'media',
                last_contact_at: gm.dateIso,
                created_at: gm.dateIso,
              };
              leads.unshift(lead);
            }

            let conv = conversations.find(
              (c) => c.channel === 'Gmail' && c.external_thread_id === gm.threadId
            );
            if (!conv) {
              conv = {
                id: `gm_conv_${gm.threadId}`,
                organization_id: prev.organization.id,
                lead_id: lead.id,
                channel: 'Gmail',
                unread_count: 1,
                status: 'aguardando_corretor',
                auto_mode: autoAnalyze,
                last_message_at: gm.dateIso,
                last_message_preview: `${gm.subject}: ${gm.snippet}`.slice(0, 180),
                is_real_channel: true,
                external_thread_id: gm.threadId,
                external_sender_email: gm.fromEmail,
                external_subject: gm.subject,
                external_message_id_header: gm.messageIdHeader,
              };
              conversations.unshift(conv);
              newlyImportedConvIds.push({
                convId: conv.id,
                leadId: lead.id,
                leadName: lead.name,
                text: `Assunto: ${gm.subject}\n${gm.bodyText}`,
              });
            } else {
              conv.last_message_at = gm.dateIso;
              conv.last_message_preview = `${gm.subject}: ${gm.snippet}`.slice(0, 180);
              conv.unread_count += 1;
              conv.status = 'aguardando_corretor';
              if (gm.messageIdHeader) {
                conv.external_message_id_header = gm.messageIdHeader;
              }
            }

            messages.push({
              id: msgId,
              conversation_id: conv.id,
              sender: 'client',
              sender_name: gm.fromName,
              content: `Assunto: ${gm.subject}\n\n${gm.bodyText}`,
              sent_at: gm.dateIso,
              simulated: false,
            });
          }

          return { ...prev, leads, conversations, messages };
        });

        if (autoAnalyze && newlyImportedConvIds.length > 0) {
          const target = newlyImportedConvIds[0];
          const analysis = await analyzeConversationWithCopilot({
            conversationId: target.convId,
            leadId: target.leadId,
            leadName: target.leadName,
            messages: [
              {
                id: 'tmp',
                conversation_id: target.convId,
                sender: 'client',
                sender_name: target.leadName,
                content: target.text,
                sent_at: new Date().toISOString(),
                simulated: false,
              },
            ],
            properties: db.properties,
            tone: db.settings.tone_of_voice,
          });
          setDb((prev) => ({
            ...prev,
            ai_analyses: [
              analysis,
              ...prev.ai_analyses.filter((a) => a.conversation_id !== target.convId),
            ],
          }));
        }

        pushToast({
          type: 'success',
          title: 'Gmail sincronizado',
          description: `${items.length} e-mail(s) recente(s) consultado(s) na sua conta Google.`,
        });
        return items.length;
      } catch (err) {
        if (err instanceof GmailAuthError) {
          clearGoogleAccessToken();
          setGoogleToken(null);
          setGmailError(err.message);
          pushToast({
            type: 'error',
            title: 'Sessão Gmail expirada',
            description: 'Clique em "Entrar com Google" para reconectar.',
          });
        } else {
          const message =
            err instanceof Error ? err.message : 'Erro ao sincronizar mensagens do Gmail.';
          setGmailError(message);
          pushToast({ type: 'error', title: 'Erro no Gmail', description: message });
        }
        return 0;
      } finally {
        setIsSyncingGmail(false);
      }
    },
    [googleToken, db.properties, db.settings.tone_of_voice, pushToast]
  );

  const sendRealGmailMessage = useCallback(
    async (params: {
      conversationId: string;
      to: string;
      subject: string;
      body: string;
      threadId?: string;
      inReplyTo?: string;
      generatedByAi?: boolean;
    }): Promise<boolean> => {
      if (!googleToken) {
        setGmailError('Reconecte sua conta Google para enviar e-mails.');
        return false;
      }

      try {
        await sendGmailReply(googleToken, {
          to: params.to,
          subject: params.subject,
          body: params.body,
          threadId: params.threadId,
          inReplyTo: params.inReplyTo,
        });

        const now = new Date().toISOString();
        const senderName = googleUser?.displayName || googleUser?.email || 'Corretor';
        setDb((prev) => ({
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: createId('gm_out'),
              conversation_id: params.conversationId,
              sender: 'broker',
              sender_name: senderName,
              content: params.body,
              sent_at: now,
              simulated: false,
              generated_by_ai: params.generatedByAi,
            },
          ],
          conversations: prev.conversations.map((c) =>
            c.id === params.conversationId
              ? {
                  ...c,
                  last_message_at: now,
                  last_message_preview: params.body.slice(0, 180),
                  unread_count: 0,
                  status: 'aguardando_cliente',
                }
              : c
          ),
        }));

        pushToast({
          type: 'success',
          title: 'E-mail enviado via Gmail',
          description: `Resposta enviada para ${params.to}.`,
        });
        return true;
      } catch (err) {
        if (err instanceof GmailAuthError) {
          clearGoogleAccessToken();
          setGoogleToken(null);
          setGmailError(err.message);
        }
        const msg = err instanceof Error ? err.message : 'Falha ao enviar via Gmail.';
        pushToast({ type: 'error', title: 'Erro no envio', description: msg });
        return false;
      }
    },
    [googleToken, googleUser, pushToast]
  );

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
      pushToast({ type: 'success', title: 'Cliente atualizado' });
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
      pushToast({ type: 'info', title: 'Cliente removido do CRM' });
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
      pushToast({ type: 'success', title: 'Imóvel atualizado' });
    },
    [pushToast]
  );

  const deleteProperty = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        properties: prev.properties.filter((p) => p.id !== id),
      }));
      pushToast({ type: 'info', title: 'Imóvel removido do catálogo' });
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
        title: 'Modo de análise automática alternado',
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
          description: 'Adicione ou sincronize uma mensagem antes de executar o copiloto.',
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
        sender_name:
          sender === 'client'
            ? (lead?.name ?? 'Cliente')
            : (googleUser?.displayName ?? activeProfile?.name ?? 'Corretor'),
        content: trimmed,
        sent_at: now,
        simulated: !conv.is_real_channel,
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
            ? 'Envio registrado localmente.'
            : 'Clique em "Analisar com IA" para atualizar recomendações.',
      });

      return newMsg;
    },
    [db.conversations, db.leads, db.profiles, db.settings.active_profile_id, googleUser, pushToast]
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
      pushToast({ type: 'success', title: 'Visita agendada', description: created.title });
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
      pushToast({ type: 'info', title: `Follow-up adiado por ${hours}h` });
    },
    [pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch, whatsapp_connected: false },
      }));
      pushToast({ type: 'success', title: 'Configurações salvas' });
    },
    [pushToast]
  );

  const resetDemoData = useCallback(() => {
    const fresh = veyraRepository.reset();
    setDb(fresh);
    setSelectedConversationId(fresh.conversations[0]?.id ?? null);
    setSelectedLeadIdForDrawer(null);
    pushToast({ type: 'info', title: 'Dados de demonstração restaurados' });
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
      googleUser,
      hasGoogleToken: Boolean(googleToken),
      isCheckingAuth,
      needsAuth,
      isSigningIn,
      authNotice,
      handleGoogleSignIn,
      handleGoogleSignOut,
      isSyncingGmail,
      gmailError,
      lastGmailSyncAt,
      syncedGmailCount,
      syncGmailInbox,
      sendRealGmailMessage,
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
      googleUser,
      googleToken,
      isCheckingAuth,
      needsAuth,
      isSigningIn,
      authNotice,
      handleGoogleSignIn,
      handleGoogleSignOut,
      isSyncingGmail,
      gmailError,
      lastGmailSyncAt,
      syncedGmailCount,
      syncGmailInbox,
      sendRealGmailMessage,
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
