import { useState, type FormEvent } from 'react';
import { Database, Plug, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import { SUPABASE_TABLES_BLUEPRINT } from '../repositories/veyraRepository';
import type { AiOperatingMode, ToneOfVoice } from '../types';

export function SettingsPage() {
  const { db, updateSettings, resetDemoData, setActivePage, googleUser } = useVeyraStore();
  const [organizationName, setOrganizationName] = useState(db.settings.organization_name);
  const [creci, setCreci] = useState(db.settings.creci);
  const [city, setCity] = useState(db.settings.city);
  const [stateCode, setStateCode] = useState(db.settings.state);
  const [activeProfileId, setActiveProfileId] = useState(db.settings.active_profile_id);
  const [toneOfVoice, setToneOfVoice] = useState<ToneOfVoice>(db.settings.tone_of_voice);
  const [aiMode, setAiMode] = useState<AiOperatingMode>(db.settings.ai_mode);
  const [requireApproval, setRequireApproval] = useState(db.settings.require_human_approval);
  const [maxAutoReplies, setMaxAutoReplies] = useState(
    String(db.settings.max_auto_replies_per_conversation)
  );
  const [businessHoursOnly, setBusinessHoursOnly] = useState(db.settings.business_hours_only);
  const [notifyHighIntent, setNotifyHighIntent] = useState(db.settings.notify_high_intent);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    updateSettings({
      organization_name: organizationName.trim() || 'Veyra Demo Imóveis',
      creci: creci.trim(),
      city: city.trim() || 'Salvador',
      state: stateCode.trim() || 'BA',
      active_profile_id: activeProfileId,
      tone_of_voice: toneOfVoice,
      ai_mode: aiMode,
      require_human_approval: requireApproval,
      max_auto_replies_per_conversation: Math.max(0, Math.min(10, Number(maxAutoReplies) || 0)),
      business_hours_only: businessHoursOnly,
      notify_high_intent: notifyHighIntent,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile & Agency */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#101828]">Perfil e imobiliária</h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Identificação exibida na operação demonstrativa da Veyra.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Nome da imobiliária
              </label>
              <input
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">CRECI</label>
              <input
                type="text"
                value={creci}
                onChange={(e) => setCreci(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Corretor ativo na demonstração
              </label>
              <select
                value={activeProfileId}
                onChange={(e) => setActiveProfileId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                {db.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#101828] mb-1">Cidade</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101828] mb-1">UF</label>
                <input
                  type="text"
                  maxLength={2}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Copilot Preferences */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#101828]">
                Copiloto de Inteligência Artificial
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Defina o tom das sugestões e os limites de segurança comercial.
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-[#147D8C] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Tom de voz padrão
              </label>
              <select
                value={toneOfVoice}
                onChange={(e) => setToneOfVoice(e.target.value as ToneOfVoice)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="consultivo">Consultivo</option>
                <option value="objetivo">Objetivo</option>
                <option value="acolhedor">Acolhedor</option>
                <option value="formal">Formal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Modo de operação
              </label>
              <select
                value={aiMode}
                onChange={(e) => setAiMode(e.target.value as AiOperatingMode)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="manual">Manual (sob clique)</option>
                <option value="assistido">Assistido (sugestões)</option>
                <option value="automatico_demo">Automático (apenas demo)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Limite de respostas auto/conversa
              </label>
              <input
                type="number"
                min="0"
                max="10"
                value={maxAutoReplies}
                onChange={(e) => setMaxAutoReplies(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#F1F5F9]">
            <label className="flex items-start gap-3 text-sm text-[#101828] cursor-pointer">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#147D8C]"
              />
              <span>
                <span className="font-medium block">Exigir aprovação humana antes de enviar</span>
                <span className="text-xs text-[#64748B]">
                  Recomendado para validar preço, condições de pagamento e disponibilidade antes do retorno.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 text-sm text-[#101828] cursor-pointer">
              <input
                type="checkbox"
                checked={businessHoursOnly}
                onChange={(e) => setBusinessHoursOnly(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#147D8C]"
              />
              <span>
                <span className="font-medium block">Restringir sugestões proativas ao horário comercial</span>
                <span className="text-xs text-[#64748B]">
                  Segunda a sexta, 08h às 19h; sábado, 09h às 14h.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 text-sm text-[#101828] cursor-pointer">
              <input
                type="checkbox"
                checked={notifyHighIntent}
                onChange={(e) => setNotifyHighIntent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#147D8C]"
              />
              <span>
                <span className="font-medium block">Destacar oportunidades de alta intenção</span>
                <span className="text-xs text-[#64748B]">
                  Prioriza automaticamente conversas com orçamento, prazo ou pedido de visita no Dashboard.
                </span>
              </span>
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#147D8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F6572] cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Salvar preferências
            </button>
          </div>
        </section>
      </form>

      {/* Multi-channel integrations hub link */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#147D8C]/10 text-[#147D8C]">
            <Plug className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#101828]">
              Integrações multicanal (Gmail, Instagram e WhatsApp)
            </h2>
            <p className="text-xs text-[#475569] mt-1 leading-relaxed">
              {googleUser?.email
                ? `Conta Google ativa: ${googleUser.email}. `
                : ''}
              Gerencie conexões por perfil, webhooks da Meta, fila de aprovação humana e regras de resposta automática no painel de canais.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('channels')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13253E] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Abrir Canais & Automação
        </button>
      </section>

      {/* Supabase Readiness */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-[#147D8C] mt-0.5 shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-[#101828]">
              Arquitetura preparada para Supabase
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              A interface consome a camada desacoplada <code className="font-mono text-[#0B192C]">veyraRepository</code>, pronta para substituir o armazenamento local pelas tabelas abaixo:
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
          {SUPABASE_TABLES_BLUEPRINT.map((item) => (
            <div
              key={item.table}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
            >
              <p className="font-mono font-semibold text-[#0B192C]">{item.table}</p>
              <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Reset Demo Data */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#101828]">
            Restaurar dados de demonstração
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Recarrega os 16 imóveis, 20 leads, 8 conversas, 6 visitas e follow-ups iniciais da Veyra Demo Imóveis.
          </p>
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#475569] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                setConfirmReset(false);
              }}
              className="rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Confirmar restauração
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F5F7FA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar demo
          </button>
        )}
      </section>
    </div>
  );
}
