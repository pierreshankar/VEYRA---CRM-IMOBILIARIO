import { useMemo, useState } from 'react';
import {
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import {
  INTENT_LABELS,
  LEAD_STAGE_LABELS,
  LEAD_STAGES_ORDER,
  PRIORITY_LABELS,
  type Lead,
  type LeadStage,
} from '../types';
import {
  formatCurrencyBRL,
  formatDateBR,
  formatRelativeTimeBR,
} from '../utils/format';

interface ClientsPageProps {
  onOpenNewLead: () => void;
  onEditLead: (lead: Lead) => void;
}

export function ClientsPage({ onOpenNewLead, onEditLead }: ClientsPageProps) {
  const {
    db,
    deleteLead,
    moveLeadStage,
    selectedLeadIdForDrawer,
    setSelectedLeadIdForDrawer,
    openConversationForLead,
    openSmartMatchForLead,
  } = useVeyraStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | 'todos'>('todos');
  const [brokerFilter, setBrokerFilter] = useState<string>('todos');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...db.leads]
      .sort((a, b) => b.last_contact_at.localeCompare(a.last_contact_at))
      .filter((lead) => {
        if (stageFilter !== 'todos' && lead.stage !== stageFilter) return false;
        if (brokerFilter !== 'todos' && lead.assigned_profile_id !== brokerFilter) return false;
        if (q) {
          const hay = `${lead.name} ${lead.phone} ${lead.origin} ${lead.desired_neighborhoods.join(' ')} ${lead.property_type ?? ''}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
  }, [db.leads, searchQuery, stageFilter, brokerFilter]);

  const activeLead = useMemo(
    () => db.leads.find((l) => l.id === selectedLeadIdForDrawer) ?? null,
    [db.leads, selectedLeadIdForDrawer]
  );

  const activeLeadMessages = useMemo(() => {
    if (!activeLead) return [];
    const convIds = new Set(
      db.conversations.filter((c) => c.lead_id === activeLead.id).map((c) => c.id)
    );
    return db.messages
      .filter((m) => convIds.has(m.conversation_id))
      .sort((a, b) => b.sent_at.localeCompare(a.sent_at))
      .slice(0, 6);
  }, [activeLead, db.conversations, db.messages]);

  const activeLeadTasks = useMemo(() => {
    if (!activeLead) return [];
    return db.follow_ups.filter((f) => f.lead_id === activeLead.id && f.status === 'pendente');
  }, [activeLead, db.follow_ups]);

  return (
    <div className="space-y-5 max-w-[1440px]">
      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, telefone, bairro ou origem..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as LeadStage | 'todos')}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
          >
            <option value="todos">Todos os estágios</option>
            {LEAD_STAGES_ORDER.map((st) => (
              <option key={st} value={st}>
                {LEAD_STAGE_LABELS[st]}
              </option>
            ))}
          </select>

          <select
            value={brokerFilter}
            onChange={(e) => setBrokerFilter(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
          >
            <option value="todos">Todos os corretores</option>
            {db.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenNewLead}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#147D8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F6572] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Cadastrar cliente
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Telefone</th>
                <th className="px-4 py-3">Interesse</th>
                <th className="px-4 py-3">Origem</th>
                <th className="px-4 py-3">Estágio</th>
                <th className="px-4 py-3">Último contato</th>
                <th className="px-4 py-3">Corretor</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-[#475569]">
                    Nenhum cliente encontrado com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredLeads.map((lead) => {
                  const broker = db.profiles.find((p) => p.id === lead.assigned_profile_id);
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadIdForDrawer(lead.id)}
                      className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#101828]">{lead.name}</p>
                        <p className="text-xs text-[#64748B] truncate max-w-[200px]">
                          {lead.budget_max
                            ? `Até ${formatCurrencyBRL(lead.budget_max)}`
                            : PRIORITY_LABELS[lead.priority]}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        {lead.phone}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#101828] whitespace-nowrap">
                        {INTENT_LABELS[lead.interest]}
                        {lead.property_type ? ` · ${lead.property_type}` : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                        {lead.origin}
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={lead.stage}
                          onChange={(e) => moveLeadStage(lead.id, e.target.value as LeadStage)}
                          className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-medium text-[#101828] focus:border-[#147D8C] focus:outline-none"
                        >
                          {LEAD_STAGES_ORDER.map((st) => (
                            <option key={st} value={st}>
                              {LEAD_STAGE_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        {formatDateBR(lead.last_contact_at)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                        {broker?.name ?? 'Não atribuído'}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openConversationForLead(lead.id)}
                            className="p-1.5 rounded-md text-[#475569] hover:bg-[#EEF6F7] hover:text-[#147D8C] cursor-pointer"
                            title="Abrir conversa"
                            aria-label={`Abrir conversa com ${lead.name}`}
                          >
                            <MessageSquareText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditLead(lead)}
                            className="p-1.5 rounded-md text-[#475569] hover:bg-[#F1F5F9] hover:text-[#101828] cursor-pointer"
                            title="Editar"
                            aria-label={`Editar ${lead.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(lead.id)}
                            className="p-1.5 rounded-md text-[#475569] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                            title="Excluir"
                            aria-label={`Excluir ${lead.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#E2E8F0] px-4 py-2.5 text-xs text-[#64748B] tabular-nums">
          Exibindo {filteredLeads.length} de {db.leads.length} clientes cadastrados
        </div>
      </div>

      {/* Confirm delete dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/45 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#101828]">Excluir cliente?</h3>
              <p className="text-xs text-[#475569] mt-1">
                Esta ação remove o lead e seus vínculos locais (conversas, visitas e follow-ups).
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-medium text-[#475569] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteLead(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] cursor-pointer"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Client profile slide-over drawer */}
      {activeLead && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#0B192C]/35">
          <div className="w-full max-w-md bg-white h-full border-l border-[#E2E8F0] shadow-xl flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#101828] truncate">
                  {activeLead.name}
                </h2>
                <p className="text-xs text-[#475569] mt-0.5 tabular-nums">
                  {activeLead.phone} · {activeLead.origin}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeadIdForDrawer(null)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F5F7FA] cursor-pointer"
                aria-label="Fechar perfil"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto veyra-scroll p-5 space-y-5 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openConversationForLead(activeLead.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#13253E] cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Abrir conversa
                </button>
                <button
                  type="button"
                  onClick={() => openSmartMatchForLead(activeLead.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#147D8C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F6572] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Smart Match
                </button>
                <button
                  type="button"
                  onClick={() => onEditLead(activeLead)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#101828] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </button>
              </div>

              <div className="border-t border-[#E2E8F0] pt-4">
                <h3 className="text-sm font-bold text-[#101828] mb-3">
                  Informações comerciais
                </h3>
                <dl className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[#64748B]">Estágio</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5">
                      {LEAD_STAGE_LABELS[activeLead.stage]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Prioridade</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5">
                      {PRIORITY_LABELS[activeLead.priority]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Interesse</dt>
                    <dd className="font-medium text-[#101828] mt-0.5">
                      {INTENT_LABELS[activeLead.interest]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Tipo desejado</dt>
                    <dd className="font-medium text-[#101828] mt-0.5">
                      {activeLead.property_type ?? 'Não informado'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Orçamento mín.</dt>
                    <dd className="font-medium text-[#101828] mt-0.5 tabular-nums">
                      {formatCurrencyBRL(activeLead.budget_min)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Orçamento máx.</dt>
                    <dd className="font-medium text-[#101828] mt-0.5 tabular-nums">
                      {formatCurrencyBRL(activeLead.budget_max)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#64748B]">Bairros desejados</dt>
                    <dd className="font-medium text-[#101828] mt-0.5">
                      {activeLead.desired_neighborhoods.length > 0
                        ? activeLead.desired_neighborhoods.join(', ')
                        : 'Não especificados'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Pagamento</dt>
                    <dd className="font-medium text-[#101828] mt-0.5">
                      {activeLead.payment_method ?? 'Não informado'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Prazo</dt>
                    <dd className="font-medium text-[#101828] mt-0.5">
                      {activeLead.timeline ?? 'Não informado'}
                    </dd>
                  </div>
                </dl>
                {activeLead.notes && (
                  <p className="mt-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-[#475569] leading-relaxed">
                    {activeLead.notes}
                  </p>
                )}
              </div>

              <div className="border-t border-[#E2E8F0] pt-4">
                <h3 className="text-sm font-bold text-[#101828] mb-2.5">
                  Tarefas pendentes ({activeLeadTasks.length})
                </h3>
                {activeLeadTasks.length === 0 ? (
                  <p className="text-[#64748B]">Nenhuma tarefa de follow-up em aberto.</p>
                ) : (
                  <ul className="space-y-2">
                    {activeLeadTasks.map((t) => (
                      <li
                        key={t.id}
                        className="rounded-lg border border-[#E2E8F0] p-3 text-[#475569]"
                      >
                        <p className="font-medium text-[#101828]">{t.reason}</p>
                        <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                          Vencimento: {formatDateBR(t.due_date)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-[#E2E8F0] pt-4">
                <h3 className="text-sm font-bold text-[#101828] mb-2.5">
                  Últimas mensagens
                </h3>
                {activeLeadMessages.length === 0 ? (
                  <p className="text-[#64748B]">Nenhuma conversa registrada ainda.</p>
                ) : (
                  <div className="space-y-2">
                    {activeLeadMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                      >
                        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                          <span className="font-medium text-[#101828]">{msg.sender_name}</span>
                          <span>{formatRelativeTimeBR(msg.sent_at)}</span>
                        </div>
                        <p className="mt-1 text-[#475569] leading-relaxed">{msg.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
