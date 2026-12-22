import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  ChevronRight,
  Loader2,
  Mail,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import {
  INTENT_LABELS,
  LEAD_STAGE_LABELS,
  LEAD_STAGES_ORDER,
  PRIORITY_LABELS,
  type LeadStage,
  type PriorityLevel,
} from '../types';
import {
  formatCurrencyBRL,
  formatRelativeTimeBR,
  formatTimeBR,
  getInitials,
} from '../utils/format';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { PropertyImage } from '../components/PropertyImage';

type ConversationFilter = 'todas' | 'nao_lidas' | 'alta' | 'pendentes';
type ChannelFilter = 'todos' | 'Gmail' | 'WhatsApp' | 'Instagram';
type MobilePane = 'lista' | 'chat' | 'copiloto';

interface PendingRealSend {
  conversationId: string;
  channel: 'Gmail' | 'WhatsApp' | 'Instagram';
  recipient: string;
  subject?: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  generatedByAi: boolean;
}

const PRIORITY_TEXT_CLASS: Record<PriorityLevel, string> = {
  alta: 'text-[#16A34A]',
  media: 'text-[#D97706]',
  baixa: 'text-[#475569]',
};

export function InboxPage() {
  const {
    db,
    selectedConversationId,
    setSelectedConversationId,
    markConversationRead,
    toggleConversationAutoMode,
    sendMessage,
    analyzeConversation,
    analyzingConversationId,
    moveLeadStage,
    openSmartMatchForLead,
    hasGoogleToken,
    isSyncingGmail,
    syncGmailInbox,
    sendRealGmailMessage,
    pushToast,
  } = useVeyraStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ConversationFilter>('todas');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('todos');
  const [mobilePane, setMobilePane] = useState<MobilePane>('chat');
  const [draftReply, setDraftReply] = useState('');
  const [draftSuggested, setDraftSuggested] = useState('');
  const [simPanelOpen, setSimPanelOpen] = useState(false);
  const [simClientText, setSimClientText] = useState('');
  const [lastUsedAiSuggestion, setLastUsedAiSuggestion] = useState(false);
  const [pendingRealSend, setPendingRealSend] = useState<PendingRealSend | null>(null);
  const [isSendingReal, setIsSendingReal] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const selectedConversation = useMemo(
    () => db.conversations.find((c) => c.id === selectedConversationId) ?? db.conversations[0] ?? null,
    [db.conversations, selectedConversationId]
  );

  const selectedLead = useMemo(
    () =>
      selectedConversation
        ? db.leads.find((l) => l.id === selectedConversation.lead_id) ?? null
        : null,
    [db.leads, selectedConversation]
  );

  const selectedMessages = useMemo(
    () =>
      selectedConversation
        ? db.messages
            .filter((m) => m.conversation_id === selectedConversation.id)
            .sort((a, b) => a.sent_at.localeCompare(b.sent_at))
        : [],
    [db.messages, selectedConversation]
  );

  const latestAnalysis = useMemo(
    () =>
      selectedConversation
        ? db.ai_analyses.find((a) => a.conversation_id === selectedConversation.id) ?? null
        : null,
    [db.ai_analyses, selectedConversation]
  );

  const recommendedProperties = useMemo(() => {
    if (!latestAnalysis) return [];
    return latestAnalysis.recommended_property_ids
      .map((id) => db.properties.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p && p.availability === 'disponivel'));
  }, [latestAnalysis, db.properties]);

  useEffect(() => {
    if (latestAnalysis?.suggested_reply) {
      setDraftSuggested(latestAnalysis.suggested_reply);
    } else {
      setDraftSuggested('');
    }
  }, [latestAnalysis?.id, latestAnalysis?.suggested_reply]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [selectedMessages.length, selectedConversation?.id]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...db.conversations]
      .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
      .filter((conv) => {
        const lead = db.leads.find((l) => l.id === conv.lead_id);
        if (!lead) return false;
        if (filter === 'nao_lidas' && conv.unread_count === 0) return false;
        if (filter === 'alta' && lead.priority !== 'alta') return false;
        if (filter === 'pendentes' && conv.status !== 'aguardando_corretor') return false;
        if (channelFilter !== 'todos') {
          if (channelFilter === 'WhatsApp' && !conv.channel.toLowerCase().includes('whatsapp')) {
            return false;
          }
          if (channelFilter === 'Instagram' && conv.channel !== 'Instagram') return false;
          if (channelFilter === 'Gmail' && conv.channel !== 'Gmail') return false;
        }
        if (q) {
          const hay = `${lead.name} ${conv.last_message_preview} ${conv.channel} ${conv.external_subject ?? ''} ${lead.desired_neighborhoods.join(' ')}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
  }, [channelFilter, db.conversations, db.leads, filter, searchQuery]);

  const handleSelectConversation = (convId: string) => {
    setSelectedConversationId(convId);
    markConversationRead(convId);
    setMobilePane('chat');
    setLastUsedAiSuggestion(false);
  };

  const handleSendBrokerReply = () => {
    if (!selectedConversation || !draftReply.trim()) return;
    const text = draftReply.trim();

    if (
      selectedConversation.is_real_channel &&
      selectedConversation.channel === 'Gmail' &&
      selectedConversation.external_sender_email
    ) {
      const baseSubject = selectedConversation.external_subject || 'Atendimento Veyra';
      const replySubject = baseSubject.toLowerCase().startsWith('re:')
        ? baseSubject
        : `Re: ${baseSubject}`;
      setPendingRealSend({
        conversationId: selectedConversation.id,
        channel: 'Gmail',
        recipient: selectedConversation.external_sender_email,
        subject: replySubject,
        body: text,
        threadId: selectedConversation.external_thread_id,
        inReplyTo: selectedConversation.external_message_id_header,
        generatedByAi: lastUsedAiSuggestion,
      });
      return;
    }

    if (
      selectedConversation.is_real_channel &&
      (selectedConversation.channel === 'WhatsApp' ||
        selectedConversation.channel === 'Instagram') &&
      selectedConversation.external_recipient_id
    ) {
      setPendingRealSend({
        conversationId: selectedConversation.id,
        channel: selectedConversation.channel,
        recipient: selectedConversation.external_recipient_id,
        body: text,
        generatedByAi: lastUsedAiSuggestion,
      });
      return;
    }

    sendMessage(selectedConversation.id, text, 'broker', lastUsedAiSuggestion);
    setDraftReply('');
    setLastUsedAiSuggestion(false);
  };

  const handleConfirmRealSend = async () => {
    if (!pendingRealSend) return;
    setIsSendingReal(true);
    try {
      if (pendingRealSend.channel === 'Gmail') {
        const ok = await sendRealGmailMessage({
          conversationId: pendingRealSend.conversationId,
          to: pendingRealSend.recipient,
          subject: pendingRealSend.subject ?? 'Re: Atendimento Veyra',
          body: pendingRealSend.body,
          threadId: pendingRealSend.threadId,
          inReplyTo: pendingRealSend.inReplyTo,
          generatedByAi: pendingRealSend.generatedByAi,
        });
        if (ok) {
          setDraftReply('');
          setLastUsedAiSuggestion(false);
        }
      } else {
        const res = await fetch('/api/channels/reply', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: pendingRealSend.channel === 'Instagram' ? 'instagram' : 'whatsapp',
            recipientId: pendingRealSend.recipient,
            text: pendingRealSend.body,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: `Falha ao enviar via ${pendingRealSend.channel}`,
            description:
              data.error ?? 'Verifique a conexão Meta na página Canais & Automação.',
          });
        } else {
          sendMessage(
            pendingRealSend.conversationId,
            pendingRealSend.body,
            'broker',
            pendingRealSend.generatedByAi
          );
          setDraftReply('');
          setLastUsedAiSuggestion(false);
          pushToast({
            type: 'success',
            title: `Resposta enviada via ${pendingRealSend.channel}`,
          });
        }
      }
    } catch {
      pushToast({
        type: 'error',
        title: 'Erro de comunicação',
        description: 'Não foi possível concluir o envio externo.',
      });
    } finally {
      setIsSendingReal(false);
      setPendingRealSend(null);
    }
  };

  const handleSimulateClientMessage = async () => {
    if (!selectedConversation || !simClientText.trim()) return;
    const text = simClientText;
    sendMessage(selectedConversation.id, text, 'client', false);
    setSimClientText('');
    setSimPanelOpen(false);
    if (selectedConversation.auto_mode) {
      await analyzeConversation(selectedConversation.id);
    }
  };

  const handleUseSuggestedReply = () => {
    if (!draftSuggested.trim()) return;
    setDraftReply(draftSuggested.trim());
    setLastUsedAiSuggestion(true);
    setMobilePane('chat');
  };

  const handleInsertPropertySnippet = (code: string, title: string, neighborhood: string, price: number, bedrooms: number) => {
    const snippet = `Separei esta opção disponível: ${title} (${code}) em ${neighborhood}, ${bedrooms} quarto(s), por ${formatCurrencyBRL(price)}. Quer que eu agende uma visita?`;
    setDraftReply((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
    setMobilePane('chat');
  };

  const isAnalyzing = Boolean(
    selectedConversation && analyzingConversationId === selectedConversation.id
  );

  return (
    <div className="flex flex-1 flex-col min-h-0 h-[calc(100vh-4rem)]">
      {/* Mobile / Tablet pane switcher */}
      <div className="flex xl:hidden items-center gap-1 border-b border-[#E2E8F0] bg-white px-3 py-2 shrink-0">
        {(
          [
            { id: 'lista', label: 'Conversas' },
            { id: 'chat', label: 'Atendimento' },
            { id: 'copiloto', label: 'Copiloto IA' },
          ] as { id: MobilePane; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobilePane(tab.id)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mobilePane === tab.id
                ? 'bg-[#0B192C] text-white'
                : 'text-[#475569] hover:bg-[#F5F7FA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3-column desktop workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden bg-[#F5F7FA]">
        {/* COLUMN 1: Conversations list */}
        <section
          aria-label="Lista de conversas"
          className={`${
            mobilePane === 'lista' ? 'flex' : 'hidden'
          } xl:flex w-full xl:w-[300px] 2xl:w-[320px] shrink-0 flex-col border-r border-[#E2E8F0] bg-white min-h-0`}
        >
          <div className="p-3.5 border-b border-[#E2E8F0] space-y-2.5 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar cliente ou mensagem..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 py-2 text-xs text-[#101828] placeholder:text-[#94A3B8] focus:border-[#147D8C] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'nao_lidas', label: 'Não lidas' },
                  { id: 'alta', label: 'Alta' },
                  { id: 'pendentes', label: 'Pendentes' },
                ] as { id: ConversationFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    filter === f.id
                      ? 'bg-[#0B192C] text-white'
                      : 'bg-[#F5F7FA] text-[#475569] hover:text-[#101828]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(['todos', 'Gmail', 'WhatsApp', 'Instagram'] as ChannelFilter[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannelFilter(ch)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                      channelFilter === ch
                        ? 'border-[#147D8C] bg-[#147D8C]/10 text-[#0F6572]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#101828]'
                    }`}
                  >
                    {ch === 'todos' ? 'Todos canais' : ch}
                  </button>
                ))}
              </div>
              {hasGoogleToken && (
                <button
                  type="button"
                  onClick={() => void syncGmailInbox(false)}
                  disabled={isSyncingGmail}
                  title="Sincronizar caixa de entrada do Gmail"
                  className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[10px] font-semibold text-[#147D8C] hover:bg-[#F5F7FA] disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncingGmail ? 'animate-spin' : ''}`} />
                  Gmail
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto veyra-scroll divide-y divide-[#F1F5F9]">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-[#101828]">Nenhuma conversa encontrada</p>
                <p className="text-xs text-[#475569] mt-1">
                  Ajuste a busca ou remova os filtros ativos.
                </p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const lead = db.leads.find((l) => l.id === conv.lead_id);
                if (!lead) return null;
                const isSelected = selectedConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#147D8C]/8' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                            isSelected
                              ? 'bg-[#147D8C] text-white'
                              : 'bg-[#E8EEF3] text-[#0B192C]'
                          }`}
                        >
                          {getInitials(lead.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#101828] truncate">
                            {lead.name}
                          </p>
                          <p className="text-[11px] text-[#475569] truncate flex items-center gap-1">
                            {conv.is_real_channel && (
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full bg-[#16A34A] shrink-0"
                                title="Canal conectado ao vivo"
                              />
                            )}
                            <span>
                              {conv.channel} · {LEAD_STAGE_LABELS[lead.stage]}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end shrink-0 gap-1">
                        <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatRelativeTimeBR(conv.last_message_at)}
                        </span>
                        {conv.unread_count > 0 && (
                          <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#147D8C] px-1 text-[10px] font-bold text-white tabular-nums">
                            {conv.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {conv.last_message_preview}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#64748B]">
                      <span className={`font-medium ${PRIORITY_TEXT_CLASS[lead.priority]}`}>
                        {PRIORITY_LABELS[lead.priority]}
                      </span>
                      {conv.status === 'aguardando_corretor' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Aguardando resposta</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* COLUMN 2: Chat history & composer */}
        <section
          aria-label="Histórico da conversa"
          className={`${
            mobilePane === 'chat' ? 'flex' : 'hidden'
          } xl:flex flex-1 flex-col min-w-0 min-h-0 bg-[#F5F7FA]`}
        >
          {!selectedConversation || !selectedLead ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-base font-semibold text-[#101828]">
                Selecione uma conversa para atender
              </p>
              <p className="text-sm text-[#475569] mt-1">
                O copiloto da Veyra analisa o histórico e sugere imóveis compatíveis.
              </p>
            </div>
          ) : (
            <>
              {/* Conversation top bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-5 py-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B192C] text-xs font-semibold text-white">
                    {getInitials(selectedLead.name)}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#101828] truncate">
                      {selectedLead.name}
                    </h2>
                    <p className="text-xs text-[#475569] truncate">
                      {selectedConversation.channel === 'Gmail' &&
                      selectedConversation.external_sender_email
                        ? `${selectedConversation.external_sender_email} · Gmail`
                        : `${selectedLead.phone} · ${selectedConversation.channel}`}
                      {selectedConversation.external_subject
                        ? ` · ${selectedConversation.external_subject}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleConversationAutoMode(selectedConversation.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedConversation.auto_mode
                        ? 'border-[#147D8C] bg-[#147D8C]/10 text-[#0F6572]'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:text-[#101828]'
                    }`}
                    title="Alternar entre análise manual e automática demonstrativa ao receber mensagem simulada"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    {selectedConversation.auto_mode ? 'Auto (demo)' : 'Manual'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSimPanelOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-[#147D8C]" />
                    Simular cliente
                  </button>

                  <button
                    type="button"
                    onClick={() => analyzeConversation(selectedConversation.id)}
                    disabled={isAnalyzing}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#147D8C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F6572] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isAnalyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Analisar com IA
                  </button>
                </div>
              </div>

              {/* Optional simulated incoming client message composer */}
              {simPanelOpen && (
                <div className="border-b border-[#E2E8F0] bg-[#EEF6F7] px-4 sm:px-5 py-3 shrink-0">
                  <p className="text-xs font-semibold text-[#0B192C] mb-1.5">
                    Inserir mensagem recebida simulada de {selectedLead.name}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={simClientText}
                      onChange={(e) => setSimClientText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSimulateClientMessage();
                        }
                      }}
                      placeholder="Ex.: Pretendo financiar com FGTS e prefiro Pituba ou Barra. Consigo visitar sábado?"
                      className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSimulateClientMessage}
                        disabled={!simClientText.trim()}
                        className="rounded-lg bg-[#0B192C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13253E] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        Registrar entrada
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimPanelOpen(false)}
                        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#475569] hover:text-[#101828] cursor-pointer"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Messages scroll area */}
              <div className="flex-1 overflow-y-auto veyra-scroll px-4 sm:px-6 py-5 space-y-4">
                <div className="text-center">
                  {selectedConversation.is_real_channel ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#147D8C]/25 bg-[#147D8C]/8 px-3 py-1 text-[11px] font-medium text-[#0F6572]">
                      <Mail className="w-3 h-3" />
                      Canal conectado ({selectedConversation.channel}) · Envio real mediante confirmação
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Canal demonstrativo · Nenhum disparo real de mensagens é realizado
                    </span>
                  )}
                </div>

                {selectedMessages.map((msg) => {
                  const isBroker = msg.sender === 'broker';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isBroker ? 'items-end' : 'items-start'}`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[11px] text-[#64748B]">
                        <span className="font-medium text-[#475569]">{msg.sender_name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatTimeBR(msg.sent_at)}</span>
                        {msg.generated_by_ai && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#147D8C] font-medium">Apoiado pela IA</span>
                          </>
                        )}
                      </div>
                      <div
                        className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                          isBroker
                            ? 'bg-[#0B192C] text-white'
                            : 'bg-white border border-[#E2E8F0] text-[#101828]'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply composer */}
              <div className="border-t border-[#E2E8F0] bg-white px-4 sm:px-5 py-3.5 shrink-0">
                <div className="flex flex-col gap-2">
                  <textarea
                    rows={2}
                    value={draftReply}
                    onChange={(e) => setDraftReply(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        handleSendBrokerReply();
                      }
                    }}
                    placeholder={
                      selectedConversation.is_real_channel
                        ? `Escreva sua resposta via ${selectedConversation.channel} (pedirá confirmação antes do envio real)...`
                        : 'Escreva sua resposta (envio simulado local)...'
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#101828] placeholder:text-[#94A3B8] focus:border-[#147D8C] focus:bg-white focus:outline-none resize-none"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-[#64748B] truncate">
                      {selectedConversation.is_real_channel
                        ? `Confirmação obrigatória antes de enviar via ${selectedConversation.channel}`
                        : lastUsedAiSuggestion
                          ? 'Sugestão do copiloto carregada para revisão humana'
                          : 'Ctrl + Enter para registrar envio simulado'}
                    </span>
                    <button
                      type="button"
                      onClick={handleSendBrokerReply}
                      disabled={!draftReply.trim() || isSendingReal}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13253E] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isSendingReal ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {selectedConversation.is_real_channel
                        ? `Enviar via ${selectedConversation.channel}`
                        : 'Enviar resposta'}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>

        {/* COLUMN 3: AI Copilot & Client Context */}
        <aside
          aria-label="Perfil do cliente e Copiloto IA"
          className={`${
            mobilePane === 'copiloto' ? 'flex' : 'hidden'
          } xl:flex w-full xl:w-[360px] 2xl:w-[390px] shrink-0 flex-col border-l border-[#E2E8F0] bg-white min-h-0 overflow-y-auto veyra-scroll`}
        >
          {!selectedConversation || !selectedLead ? (
            <div className="p-6 text-xs text-[#475569]">
              Nenhum atendimento selecionado.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {/* Client profile & stage */}
              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="w-4 h-4 text-[#147D8C] shrink-0" />
                    <h3 className="text-sm font-bold text-[#101828] truncate">
                      Perfil comercial
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => openSmartMatchForLead(selectedLead.id)}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-[#147D8C] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Ver Smart Match
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#64748B]">Estágio no funil</p>
                    <select
                      value={selectedLead.stage}
                      onChange={(e) => moveLeadStage(selectedLead.id, e.target.value as LeadStage)}
                      className="mt-1 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 text-xs font-medium text-[#101828] focus:border-[#147D8C] focus:outline-none"
                    >
                      {LEAD_STAGES_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {LEAD_STAGE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Origem</p>
                    <p className="mt-2 font-medium text-[#101828]">{selectedLead.origin}</p>
                  </div>
                </div>
              </div>

              {/* AI Copilot analysis block */}
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#147D8C]" />
                    <h3 className="text-sm font-bold text-[#101828]">Análise do copiloto</h3>
                  </div>
                  {latestAnalysis && (
                    <span className="text-[11px] font-medium text-[#475569]">
                      {latestAnalysis.engine === 'gemini'
                        ? 'Gemini (servidor)'
                        : 'Modo demonstrativo'}
                    </span>
                  )}
                </div>

                {isAnalyzing ? (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center gap-3 text-xs text-[#475569]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#147D8C] shrink-0" />
                    Interpretando mensagens e cruzando catálogo disponível...
                  </div>
                ) : !latestAnalysis ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2.5">
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Ainda não há análise estruturada para esta conversa. Clique abaixo para extrair critérios, objeções e recomendações.
                    </p>
                    <button
                      type="button"
                      onClick={() => analyzeConversation(selectedConversation.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#147D8C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F6572] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Analisar agora
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5 text-xs">
                    {latestAnalysis.notice && (
                      <p className="text-[11px] leading-snug text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                        {latestAnalysis.notice}
                      </p>
                    )}

                    {/* Summary */}
                    <div>
                      <p className="font-semibold text-[#101828] mb-1">Resumo</p>
                      <p className="text-[#475569] leading-relaxed">{latestAnalysis.summary}</p>
                    </div>

                    {/* Priority classification */}
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#101828]">Classificação</span>
                        <span
                          className={`font-semibold ${PRIORITY_TEXT_CLASS[latestAnalysis.priority]}`}
                        >
                          {PRIORITY_LABELS[latestAnalysis.priority]}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#475569] leading-relaxed">
                        {latestAnalysis.priority_justification}
                      </p>
                    </div>

                    {/* Extracted structured fields */}
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                      <div>
                        <dt className="text-[#64748B]">Intenção</dt>
                        <dd className="font-medium text-[#101828] mt-0.5">
                          {INTENT_LABELS[latestAnalysis.intent]}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Tipo</dt>
                        <dd className="font-medium text-[#101828] mt-0.5">
                          {latestAnalysis.property_type ?? 'Não informado'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Orçamento mín.</dt>
                        <dd className="font-medium text-[#101828] mt-0.5 tabular-nums">
                          {formatCurrencyBRL(latestAnalysis.budget_min)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Orçamento máx.</dt>
                        <dd className="font-medium text-[#101828] mt-0.5 tabular-nums">
                          {formatCurrencyBRL(latestAnalysis.budget_max)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Quartos</dt>
                        <dd className="font-medium text-[#101828] mt-0.5 tabular-nums">
                          {latestAnalysis.bedrooms ? `${latestAnalysis.bedrooms}+` : 'Não informado'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Pagamento</dt>
                        <dd className="font-medium text-[#101828] mt-0.5">
                          {latestAnalysis.payment_method ?? 'Não informado'}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[#64748B]">Localização desejada</dt>
                        <dd className="font-medium text-[#101828] mt-0.5">
                          {latestAnalysis.desired_neighborhoods.length > 0
                            ? `${latestAnalysis.desired_neighborhoods.join(', ')}${latestAnalysis.desired_city ? ` · ${latestAnalysis.desired_city}` : ''}`
                            : latestAnalysis.desired_city ?? 'Não informada'}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[#64748B]">Prazo</dt>
                        <dd className="font-medium text-[#101828] mt-0.5">
                          {latestAnalysis.timeline ?? 'Não informado'}
                        </dd>
                      </div>
                    </dl>

                    {latestAnalysis.objections.length > 0 && (
                      <div>
                        <p className="font-semibold text-[#101828] mb-1 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                          Objeções identificadas
                        </p>
                        <ul className="space-y-1 text-[#475569]">
                          {latestAnalysis.objections.map((obj) => (
                            <li key={obj} className="leading-snug">
                              · {obj}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {latestAnalysis.missing_info.length > 0 && (
                      <div>
                        <p className="font-semibold text-[#101828] mb-1">
                          Informações ainda não fornecidas
                        </p>
                        <ul className="space-y-1 text-[#475569]">
                          {latestAnalysis.missing_info.map((item) => (
                            <li key={item} className="leading-snug">
                              · {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div>
                      <p className="font-semibold text-[#101828] mb-1">
                        Próxima ação recomendada
                      </p>
                      <p className="text-[#147D8C] font-medium leading-relaxed">
                        {latestAnalysis.next_action}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Suggested Reply */}
              {latestAnalysis && (
                <div className="p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#101828]">Resposta sugerida</h3>
                  <textarea
                    rows={4}
                    value={draftSuggested}
                    onChange={(e) => setDraftSuggested(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#101828] leading-relaxed focus:border-[#147D8C] focus:bg-white focus:outline-none resize-none"
                  />
                  <button
                    type="button"
                    onClick={handleUseSuggestedReply}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B192C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13253E] transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Usar resposta no atendimento
                  </button>
                </div>
              )}

              {/* Recommended Properties */}
              <div className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#147D8C]" />
                  <h3 className="text-sm font-bold text-[#101828]">
                    Imóveis recomendados
                  </h3>
                </div>

                {recommendedProperties.length === 0 ? (
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Nenhum imóvel disponível vinculado a esta análise ainda. Execute “Analisar com IA” ou ajuste critérios no Smart Match.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {recommendedProperties.map((prop) => (
                      <div
                        key={prop.id}
                        className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden"
                      >
                        <div className="flex gap-3 p-2.5">
                          <PropertyImage
                            src={prop.image_url}
                            alt={prop.image_alt}
                            neighborhood={prop.neighborhood}
                            className="h-16 w-20 rounded-md shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#101828] line-clamp-1">
                              {prop.title}
                            </p>
                            <p className="text-[11px] text-[#475569] mt-0.5 truncate">
                              {prop.code} · {prop.neighborhood} · {prop.bedrooms}q
                            </p>
                            <p className="text-xs font-bold text-[#0B192C] mt-1 tabular-nums">
                              {formatCurrencyBRL(prop.price)}
                              {prop.transaction === 'aluguel' ? '/mês' : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleInsertPropertySnippet(
                              prop.code,
                              prop.title,
                              prop.neighborhood,
                              prop.price,
                              prop.bedrooms
                            )
                          }
                          className="w-full border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-[#147D8C] hover:bg-[#EEF6F7] transition-colors cursor-pointer"
                        >
                          Inserir imóvel na resposta
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      <ConfirmActionModal
        open={Boolean(pendingRealSend)}
        title={
          pendingRealSend
            ? `Confirmar envio real via ${pendingRealSend.channel}`
            : 'Confirmar envio'
        }
        description={
          pendingRealSend?.channel === 'Gmail'
            ? `Esta mensagem será enviada da sua conta Google conectada para ${pendingRealSend.recipient}${pendingRealSend.subject ? ` com assunto "${pendingRealSend.subject}"` : ''}.`
            : `Esta mensagem será enviada via API oficial (${pendingRealSend?.channel}) para o destinatário ${pendingRealSend?.recipient}.`
        }
        previewText={pendingRealSend?.body}
        confirmLabel={
          isSendingReal
            ? 'Enviando...'
            : pendingRealSend
              ? `Enviar via ${pendingRealSend.channel}`
              : 'Enviar'
        }
        onConfirm={() => void handleConfirmRealSend()}
        onCancel={() => setPendingRealSend(null)}
      />
    </div>
  );
}
