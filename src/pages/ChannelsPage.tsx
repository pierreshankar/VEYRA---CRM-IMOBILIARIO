import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Instagram,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { useVeyraStore } from '../hooks/useVeyraStore';
import { formatDateTimeBR } from '../utils/format';

interface MetaStatusResponse {
  metaConfigured: boolean;
  webhookVerifyConfigured: boolean;
  callbackUrl: string;
  webhookUrl: string;
  instagram: {
    connected: boolean;
    accountName?: string;
    accountId?: string;
    connectedAt?: string;
  };
  whatsapp: {
    connected: boolean;
    accountName?: string;
    accountId?: string;
    phoneNumberId?: string | null;
    connectedAt?: string;
  };
}

interface AutomationRule {
  enabled: boolean;
  requireApproval: boolean;
  businessHoursOnly: boolean;
  maxRepliesPerConversation: number;
  tone: 'consultivo' | 'objetivo' | 'acolhedor' | 'formal';
}

interface AutomationEvent {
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
  status:
    | 'aguardando_aprovacao'
    | 'enviado_automaticamente'
    | 'aprovado_enviado'
    | 'rejeitado'
    | 'erro_envio';
  deliveryNote?: string;
}

const DEFAULT_RULES: Record<'whatsapp' | 'instagram' | 'gmail', AutomationRule> = {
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
};

export function ChannelsPage() {
  const {
    db,
    googleUser,
    hasGoogleToken,
    isSigningIn,
    handleGoogleSignIn,
    handleGoogleSignOut,
    isSyncingGmail,
    gmailError,
    lastGmailSyncAt,
    syncedGmailCount,
    syncGmailInbox,
    pushToast,
  } = useVeyraStore();

  const [metaStatus, setMetaStatus] = useState<MetaStatusResponse | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [connectingChannel, setConnectingChannel] = useState<'instagram' | 'whatsapp' | null>(null);
  const [rules, setRules] = useState<Record<'whatsapp' | 'instagram' | 'gmail', AutomationRule>>(DEFAULT_RULES);
  const [events, setEvents] = useState<AutomationEvent[]>([]);
  const [editedReplies, setEditedReplies] = useState<Record<string, string>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Test flow form
  const [testChannel, setTestChannel] = useState<'whatsapp' | 'instagram' | 'gmail'>('whatsapp');
  const [testSender, setTestSender] = useState('Lucas Prado');
  const [testMessage, setTestMessage] = useState(
    'Olá! Vi um apartamento de 2 quartos perto da praia em Salvador até R$ 450 mil. Aceita financiamento?'
  );
  const [isTestingFlow, setIsTestingFlow] = useState(false);

  // Explicit confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    previewText?: string;
    confirmLabel: string;
    tone: 'primary' | 'danger' | 'warning';
    onConfirm: () => Promise<void> | void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirmar',
    tone: 'primary',
    onConfirm: () => {},
  });

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const loadServerState = useCallback(async () => {
    try {
      const [statusRes, rulesRes, eventsRes] = await Promise.all([
        fetch('/api/auth/meta/status', { credentials: 'include' }),
        fetch('/api/automation/rules', { credentials: 'include' }),
        fetch('/api/webhooks/events', { credentials: 'include' }),
      ]);
      if (statusRes.ok) {
        setMetaStatus((await statusRes.json()) as MetaStatusResponse);
      }
      if (rulesRes.ok) {
        const data = (await rulesRes.json()) as {
          rules: Record<'whatsapp' | 'instagram' | 'gmail', AutomationRule>;
        };
        setRules(data.rules);
      }
      if (eventsRes.ok) {
        const data = (await eventsRes.json()) as { events: AutomationEvent[] };
        setEvents(data.events);
      }
    } catch {
      // Keep current UI state on transient errors
    }
  }, []);

  useEffect(() => {
    loadServerState();
  }, [loadServerState]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Strict exact same-origin check per OAuth security guidelines
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnectingChannel(null);
        setMetaError(null);
        loadServerState();
        pushToast({
          type: 'success',
          title: 'Canal Meta conectado',
          description:
            event.data.channel === 'whatsapp'
              ? 'WhatsApp Business vinculado ao seu perfil.'
              : 'Instagram Messaging vinculado ao seu perfil.',
        });
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnectingChannel(null);
        const msg = event.data.error || 'Falha na autenticação Meta.';
        setMetaError(msg);
        pushToast({ type: 'error', title: 'Erro ao conectar', description: msg });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [loadServerState, pushToast]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 2000);
      pushToast({ type: 'info', title: `${label} copiado` });
    } catch {
      pushToast({ type: 'error', title: 'Não foi possível copiar automaticamente' });
    }
  };

  const handleConnectMeta = async (channel: 'instagram' | 'whatsapp') => {
    setMetaError(null);
    setConnectingChannel(channel);
    try {
      const response = await fetch(`/api/auth/meta/url?channel=${channel}`, {
        credentials: 'include',
      });
      const json = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !json.url) {
        throw new Error(
          json.error || 'Configure META_APP_ID e META_APP_SECRET em Settings > Secrets.'
        );
      }

      const popup = window.open(json.url, 'veyra_meta_oauth', 'width=640,height=740');
      if (!popup) {
        setConnectingChannel(null);
        setMetaError('Pop-up bloqueado pelo navegador. Permita pop-ups para conectar sua conta.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnectingChannel(null);
        await loadServerState();
      }, 500);
    } catch (err) {
      setConnectingChannel(null);
      const msg = err instanceof Error ? err.message : 'Erro ao iniciar conexão Meta.';
      setMetaError(msg);
      pushToast({ type: 'error', title: 'Conexão pendente', description: msg });
    }
  };

  const handleDisconnectMeta = async (channel: 'instagram' | 'whatsapp') => {
    try {
      const res = await fetch('/api/auth/meta/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel }),
      });
      if (res.ok) {
        await loadServerState();
        pushToast({
          type: 'info',
          title: `${channel === 'whatsapp' ? 'WhatsApp Business' : 'Instagram'} desconectado`,
        });
      }
    } catch {
      pushToast({ type: 'error', title: 'Não foi possível desconectar agora.' });
    }
  };

  const persistRule = async (
    channel: 'whatsapp' | 'instagram' | 'gmail',
    nextRule: AutomationRule
  ) => {
    setRules((prev) => ({ ...prev, [channel]: nextRule }));
    try {
      const res = await fetch('/api/automation/rules', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, ...nextRule }),
      });
      if (!res.ok) throw new Error('Falha ao salvar regra');
      pushToast({
        type: 'success',
        title: `Automação atualizada (${channel.toUpperCase()})`,
      });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao salvar regra de automação' });
    }
  };

  const handleToggleRequireApproval = (channel: 'whatsapp' | 'instagram' | 'gmail') => {
    const current = rules[channel];
    if (current.requireApproval) {
      setConfirmState({
        open: true,
        title: 'Desativar aprovação humana?',
        description: `Ao desativar a confirmação para ${channel.toUpperCase()}, mensagens recebidas via webhook oficial poderão receber resposta automática pela IA assim que a conta estiver conectada.`,
        confirmLabel: 'Ativar envio automático',
        tone: 'warning',
        onConfirm: async () => {
          setConfirmState((prev) => ({ ...prev, open: false }));
          await persistRule(channel, { ...current, requireApproval: false });
        },
      });
      return;
    }
    void persistRule(channel, { ...current, requireApproval: true });
  };

  const handleTestIncomingFlow = async () => {
    if (!testMessage.trim()) return;
    setIsTestingFlow(true);
    try {
      const res = await fetch('/api/automation/test-incoming', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: testChannel,
          senderName: testSender.trim() || 'Cliente Teste',
          senderId: `test_${Date.now()}`,
          text: testMessage.trim(),
          properties: db.properties.map((p) => ({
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
          })),
        }),
      });
      const json = (await res.json()) as { event?: AutomationEvent; notice?: string; error?: string };
      if (!res.ok || !json.event) {
        throw new Error(json.error || 'Erro ao testar fluxo.');
      }
      setEvents((prev) => [json.event!, ...prev]);
      pushToast({
        type: 'success',
        title: 'Fluxo automático testado',
        description: json.notice,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Falha no teste',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setIsTestingFlow(false);
    }
  };

  const handleApproveEvent = (ev: AutomationEvent) => {
    const replyText = (editedReplies[ev.id] ?? ev.aiReply).trim();
    if (!replyText) return;

    if (ev.source === 'teste_fluxo' || ev.channel === 'gmail') {
      setConfirmState({
        open: true,
        title:
          ev.source === 'teste_fluxo'
            ? 'Aprovar resposta de teste?'
            : 'Confirmar envio via Gmail?',
        description:
          ev.source === 'teste_fluxo'
            ? `Este evento veio do simulador de fluxo (${ev.channel.toUpperCase()}). Deseja marcá-lo como aprovado? Nenhum disparo externo será feito para o contato fictício.`
            : `A resposta será enviada para ${ev.senderName} pela sua conta Gmail conectada.`,
        previewText: replyText,
        confirmLabel: ev.source === 'teste_fluxo' ? 'Marcar como aprovado' : 'Enviar agora',
        tone: 'primary',
        onConfirm: async () => {
          setConfirmState((prev) => ({ ...prev, open: false }));
          const res = await fetch('/api/webhooks/events/status', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventId: ev.id,
              status: 'aprovado_enviado',
              deliveryNote: 'Aprovado pelo corretor.',
            }),
          });
          if (res.ok) {
            await loadServerState();
            pushToast({ type: 'success', title: 'Resposta aprovada' });
          }
        },
      });
      return;
    }

    setConfirmState({
      open: true,
      title: `Enviar resposta via ${ev.channel === 'whatsapp' ? 'WhatsApp' : 'Instagram'}?`,
      description: `O texto abaixo será enviado para ${ev.senderName} usando a conta Meta conectada neste perfil.`,
      previewText: replyText,
      confirmLabel: 'Confirmar envio',
      tone: 'primary',
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        const res = await fetch('/api/channels/reply', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: ev.channel,
            recipientId: ev.senderId,
            text: replyText,
            eventId: ev.id,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; note?: string };
        await loadServerState();
        if (res.ok && data.ok) {
          pushToast({ type: 'success', title: 'Resposta enviada', description: data.note });
        } else {
          pushToast({
            type: 'error',
            title: 'Envio não concluído',
            description: data.error || 'Verifique a conexão Meta.',
          });
        }
      },
    });
  };

  const handleRejectEvent = async (ev: AutomationEvent) => {
    const res = await fetch('/api/webhooks/events/status', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: ev.id,
        status: 'rejeitado',
        deliveryNote: 'Descartado pelo corretor.',
      }),
    });
    if (res.ok) {
      await loadServerState();
      pushToast({ type: 'info', title: 'Sugestão descartada' });
    }
  };

  const callbackUrl = metaStatus?.callbackUrl || `${window.location.origin}/auth/callback`;
  const webhookUrl = metaStatus?.webhookUrl || `${window.location.origin}/api/webhooks/meta`;

  return (
    <div className="space-y-6 max-w-[1320px]">
      {/* Channel Cards Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 1. Google / Gmail */}
        <article className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F5F7FA] text-[#0B192C]">
                  <Mail className="w-5 h-5 text-[#147D8C]" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">Google (Gmail)</h2>
                  <p className="text-xs text-[#64748B]">Entrada e resposta por e-mail</p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold ${
                  hasGoogleToken ? 'text-[#16A34A]' : 'text-[#D97706]'
                }`}
              >
                {hasGoogleToken ? 'Conectado' : 'Requer login'}
              </span>
            </div>

            {googleUser && (
              <p className="text-xs text-[#475569] rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 truncate">
                Perfil ativo: <strong className="text-[#101828]">{googleUser.email}</strong>
              </p>
            )}

            {gmailError && (
              <p className="text-xs text-[#DC2626] rounded-lg bg-[#DC2626]/5 border border-[#DC2626]/20 px-3 py-2 leading-snug">
                {gmailError}
              </p>
            )}

            <div className="space-y-2 pt-2 border-t border-[#F1F5F9] text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#101828]">Gerar rascunho IA ao sincronizar</span>
                <input
                  type="checkbox"
                  checked={rules.gmail.enabled}
                  onChange={() =>
                    void persistRule('gmail', { ...rules.gmail, enabled: !rules.gmail.enabled })
                  }
                  className="h-4 w-4 accent-[#147D8C]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#101828]">Aprovação humana antes do envio</span>
                <input
                  type="checkbox"
                  checked={rules.gmail.requireApproval}
                  onChange={() => handleToggleRequireApproval('gmail')}
                  className="h-4 w-4 accent-[#147D8C]"
                />
              </label>
            </div>

            {lastGmailSyncAt && (
              <p className="text-[11px] text-[#64748B] tabular-nums">
                Última sincronização: {formatDateTimeBR(lastGmailSyncAt)} · {syncedGmailCount} e-mail(s)
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-2">
            {hasGoogleToken ? (
              <>
                <button
                  type="button"
                  onClick={() => syncGmailInbox(rules.gmail.enabled)}
                  disabled={isSyncingGmail}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#147D8C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F6572] disabled:opacity-60 cursor-pointer"
                >
                  {isSyncingGmail ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Sincronizar caixa do Gmail
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#101828] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Trocar conta Google
                </button>
              </>
            ) : (
              <GoogleSignInButton
                onClick={handleGoogleSignIn}
                loading={isSigningIn}
                label="Reconectar Gmail"
                className="w-full"
              />
            )}
          </div>
        </article>

        {/* 2. Instagram Messaging */}
        <article className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F5F7FA]">
                  <Instagram className="w-5 h-5 text-[#147D8C]" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">Instagram Direct</h2>
                  <p className="text-xs text-[#64748B]">Meta Messaging API</p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold ${
                  metaStatus?.instagram.connected
                    ? 'text-[#16A34A]'
                    : metaStatus?.metaConfigured
                      ? 'text-[#D97706]'
                      : 'text-[#64748B]'
                }`}
              >
                {metaStatus?.instagram.connected ? 'Conectado' : 'Desconectado'}
              </span>
            </div>

            {metaStatus?.instagram.connected ? (
              <p className="text-xs text-[#475569] rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 truncate">
                Página vinculada:{' '}
                <strong className="text-[#101828]">{metaStatus.instagram.accountName}</strong>
              </p>
            ) : (
              <p className="text-xs text-[#475569] leading-relaxed">
                Cada perfil pode vincular sua conta profissional do Instagram conectada a uma Página do Facebook via janela segura.
              </p>
            )}

            <div className="space-y-2 pt-2 border-t border-[#F1F5F9] text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#101828]">Resposta automática com IA</span>
                <input
                  type="checkbox"
                  checked={rules.instagram.enabled}
                  onChange={() =>
                    void persistRule('instagram', {
                      ...rules.instagram,
                      enabled: !rules.instagram.enabled,
                    })
                  }
                  className="h-4 w-4 accent-[#147D8C]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#101828]">Exigir aprovação humana</span>
                <input
                  type="checkbox"
                  checked={rules.instagram.requireApproval}
                  onChange={() => handleToggleRequireApproval('instagram')}
                  className="h-4 w-4 accent-[#147D8C]"
                />
              </label>
            </div>
          </div>

          <div className="pt-2">
            {metaStatus?.instagram.connected ? (
              <button
                type="button"
                onClick={() => handleDisconnectMeta('instagram')}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
              >
                Desconectar Instagram
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleConnectMeta('instagram')}
                disabled={connectingChannel === 'instagram'}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13253E] disabled:opacity-60 cursor-pointer"
              >
                {connectingChannel === 'instagram' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Conectar Instagram
              </button>
            )}
          </div>
        </article>

        {/* 3. WhatsApp Business */}
        <article className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F5F7FA]">
                  <MessageCircle className="w-5 h-5 text-[#147D8C]" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">WhatsApp Business</h2>
                  <p className="text-xs text-[#64748B]">Meta Cloud API</p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold ${
                  metaStatus?.whatsapp.connected
                    ? 'text-[#16A34A]'
                    : metaStatus?.metaConfigured
                      ? 'text-[#D97706]'
                      : 'text-[#64748B]'
                }`}
              >
                {metaStatus?.whatsapp.connected ? 'Conectado' : 'Desconectado'}
              </span>
            </div>

            {metaStatus?.whatsapp.connected ? (
              <p className="text-xs text-[#475569] rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 truncate">
                Número vinculado:{' '}
                <strong className="text-[#101828]">{metaStatus.whatsapp.accountName}</strong>
              </p>
            ) : (
              <p className="text-xs text-[#475569] leading-relaxed">
                Conecte a conta WhatsApp Business Cloud API para receber mensagens via webhook e automatizar o primeiro atendimento.
              </p>
            )}

            <div className="space-y-2 pt-2 border-t border-[#F1F5F9] text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#101828]">Resposta automática com IA</span>
                <input
                  type="checkbox"
                  checked={rules.whatsapp.enabled}
                  onChange={() =>
                    void persistRule('whatsapp', {
                      ...rules.whatsapp,
                      enabled: !rules.whatsapp.enabled,
                    })
                  }
                  className="h-4 w-4 accent-[#147D8C]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#101828]">Exigir aprovação humana</span>
                <input
                  type="checkbox"
                  checked={rules.whatsapp.requireApproval}
                  onChange={() => handleToggleRequireApproval('whatsapp')}
                  className="h-4 w-4 accent-[#147D8C]"
                />
              </label>
            </div>
          </div>

          <div className="pt-2">
            {metaStatus?.whatsapp.connected ? (
              <button
                type="button"
                onClick={() => handleDisconnectMeta('whatsapp')}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
              >
                Desconectar WhatsApp
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleConnectMeta('whatsapp')}
                disabled={connectingChannel === 'whatsapp'}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13253E] disabled:opacity-60 cursor-pointer"
              >
                {connectingChannel === 'whatsapp' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Conectar WhatsApp Business
              </button>
            )}
          </div>
        </article>
      </section>

      {metaError && (
        <div
          role="alert"
          className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-xs font-medium text-[#DC2626]"
        >
          {metaError}
        </div>
      )}

      {/* Meta Developer Setup URLs */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#101828]">
              URLs de conexão para Instagram e WhatsApp (Meta for Developers)
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              {metaStatus?.metaConfigured
                ? 'Credenciais Meta detectadas no servidor.'
                : 'Configure META_APP_ID, META_APP_SECRET e META_WEBHOOK_VERIFY_TOKEN em Settings > Secrets para ativar a conexão real.'}
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#147D8C] shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5">
            <span className="font-semibold text-[#101828]">Callback URL (OAuth)</span>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate font-mono text-[11px] text-[#0B192C]">
                {callbackUrl}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('Callback URL', callbackUrl)}
                className="p-1.5 rounded border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#147D8C] cursor-pointer"
                aria-label="Copiar Callback URL"
              >
                {copiedField === 'Callback URL' ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5">
            <span className="font-semibold text-[#101828]">Webhook URL (mensagens recebidas)</span>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate font-mono text-[11px] text-[#0B192C]">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('Webhook URL', webhookUrl)}
                className="p-1.5 rounded border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#147D8C] cursor-pointer"
                aria-label="Copiar Webhook URL"
              >
                {copiedField === 'Webhook URL' ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* End-to-End Automation Pipeline Tester */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#101828]">
            Testar resposta automática multicanal
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Envia uma mensagem fictícia pelo mesmo motor de IA usado nos webhooks reais, cruza os imóveis disponíveis em Salvador e adiciona o resultado à fila abaixo.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#101828] mb-1">Canal</label>
            <select
              value={testChannel}
              onChange={(e) =>
                setTestChannel(e.target.value as 'whatsapp' | 'instagram' | 'gmail')
              }
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="gmail">Gmail</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-[#101828] mb-1">Remetente</label>
            <input
              type="text"
              value={testSender}
              onChange={(e) => setTestSender(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Mensagem recebida
            </label>
            <input
              type="text"
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={handleTestIncomingFlow}
              disabled={isTestingFlow || !testMessage.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#147D8C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F6572] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {isTestingFlow ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              Executar teste
            </button>
          </div>
        </div>
      </section>

      {/* Incoming Webhook & Approval Queue */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#101828]">
              Fila de automação e aprovação ({events.length})
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Histórico de mensagens recebidas via webhook real e testes do fluxo automático
            </p>
          </div>
          <button
            type="button"
            onClick={loadServerState}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#101828] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Atualizar
          </button>
        </div>

        {events.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-[#101828]">
              Nenhum evento na fila ainda
            </p>
            <p className="text-xs text-[#475569] mt-1">
              Use o botão “Executar teste” acima ou aguarde novas mensagens pelos webhooks do Instagram e WhatsApp.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {events.map((ev) => {
              const statusLabel =
                ev.status === 'aguardando_aprovacao'
                  ? 'Aguardando aprovação'
                  : ev.status === 'enviado_automaticamente'
                    ? 'Auto-processado'
                    : ev.status === 'aprovado_enviado'
                      ? 'Aprovado e enviado'
                      : ev.status === 'erro_envio'
                        ? 'Erro no envio'
                        : 'Descartado';
              const statusColor =
                ev.status === 'aprovado_enviado' || ev.status === 'enviado_automaticamente'
                  ? 'text-[#16A34A]'
                  : ev.status === 'erro_envio' || ev.status === 'rejeitado'
                    ? 'text-[#DC2626]'
                    : 'text-[#D97706]';

              return (
                <div key={ev.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#0B192C] uppercase">{ev.channel}</span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="font-semibold text-[#101828]">{ev.senderName}</span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-[#64748B]">
                        {ev.source === 'teste_fluxo' ? 'Teste de fluxo' : 'Webhook real'}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                    </div>
                    <span className="text-[11px] text-[#64748B] tabular-nums">
                      {formatDateTimeBR(ev.receivedAt)}
                    </span>
                  </div>

                  <p className="text-xs text-[#475569]">
                    <strong className="text-[#101828]">Recebida:</strong> {ev.incomingText}
                  </p>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-[#475569]">
                      Resposta gerada ({ev.aiEngine === 'gemini' ? 'Gemini' : 'Modo demonstrativo'})
                    </label>
                    <textarea
                      rows={2}
                      value={editedReplies[ev.id] ?? ev.aiReply}
                      onChange={(e) =>
                        setEditedReplies((prev) => ({ ...prev, [ev.id]: e.target.value }))
                      }
                      disabled={ev.status === 'aprovado_enviado' || ev.status === 'rejeitado'}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:bg-white focus:outline-none disabled:opacity-70 resize-none"
                    />
                    {ev.deliveryNote && (
                      <p className="text-[11px] text-[#64748B]">{ev.deliveryNote}</p>
                    )}
                  </div>

                  {(ev.status === 'aguardando_aprovacao' || ev.status === 'erro_envio') && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleRejectEvent(ev)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#DC2626] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Descartar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveEvent(ev)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#13253E] cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Aprovar e enviar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmActionModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        previewText={confirmState.previewText}
        confirmLabel={confirmState.confirmLabel}
        tone={confirmState.tone}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
