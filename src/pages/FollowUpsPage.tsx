import { useMemo, useState } from 'react';
import { Check, Clock, MessageSquareText, X } from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import { PRIORITY_LABELS, type FollowUpStatus } from '../types';
import { formatDateTimeBR } from '../utils/format';

export function FollowUpsPage() {
  const { db, setFollowUpStatus, snoozeFollowUp, openConversationForLead } = useVeyraStore();
  const [filter, setFilter] = useState<FollowUpStatus | 'todos'>('pendente');

  const items = useMemo(() => {
    const order = { alta: 0, media: 1, baixa: 2 };
    return [...db.follow_ups]
      .filter((f) => (filter === 'todos' ? true : f.status === filter))
      .sort((a, b) => order[a.priority] - order[b.priority] || b.hours_since_contact - a.hours_since_contact);
  }, [db.follow_ups, filter]);

  const counts = useMemo(
    () => ({
      pendente: db.follow_ups.filter((f) => f.status === 'pendente').length,
      adiada: db.follow_ups.filter((f) => f.status === 'adiada').length,
      concluida: db.follow_ups.filter((f) => f.status === 'concluida').length,
      descartada: db.follow_ups.filter((f) => f.status === 'descartada').length,
    }),
    [db.follow_ups]
  );

  return (
    <div className="space-y-5 max-w-[1280px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'pendente', label: `Pendentes (${counts.pendente})` },
              { id: 'adiada', label: `Adiadas (${counts.adiada})` },
              { id: 'concluida', label: `Concluídas (${counts.concluida})` },
              { id: 'descartada', label: `Descartadas (${counts.descartada})` },
              { id: 'todos', label: `Todas (${db.follow_ups.length})` },
            ] as { id: FollowUpStatus | 'todos'; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#0B192C] text-white'
                  : 'bg-[#F5F7FA] text-[#475569] hover:text-[#101828]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-[11px] text-[#64748B] whitespace-nowrap">
          Sem disparos automáticos neste piloto
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
          <p className="text-base font-semibold text-[#101828]">
            Nenhuma tarefa nesta aba
          </p>
          <p className="text-xs text-[#475569] mt-1">
            Todos os acompanhamentos desta categoria já foram tratados.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((fu) => {
            const lead = db.leads.find((l) => l.id === fu.lead_id);
            if (!lead) return null;

            return (
              <article
                key={fu.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-[#101828]">{lead.name}</h2>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span
                        className={`text-xs font-semibold ${
                          fu.priority === 'alta'
                            ? 'text-[#DC2626]'
                            : fu.priority === 'media'
                              ? 'text-[#D97706]'
                              : 'text-[#475569]'
                        }`}
                      >
                        {PRIORITY_LABELS[fu.priority]}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-xs text-[#64748B] tabular-nums">
                        {fu.hours_since_contact < 24
                          ? `${fu.hours_since_contact}h sem retorno`
                          : `${Math.floor(fu.hours_since_contact / 24)} dia(s) sem retorno`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                      <span className="font-medium text-[#101828]">Motivo:</span> {fu.reason}
                    </p>
                  </div>

                  <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                    Prazo: {formatDateTimeBR(fu.due_date)}
                  </span>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-[11px] font-semibold text-[#475569] mb-1">
                    Mensagem sugerida (revisão humana obrigatória)
                  </p>
                  <p className="text-xs text-[#101828] leading-relaxed">
                    {fu.suggested_message}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openConversationForLead(lead.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0B192C] hover:border-[#147D8C] hover:text-[#147D8C] cursor-pointer"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    Abrir conversa
                  </button>

                  {fu.status === 'pendente' || fu.status === 'adiada' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFollowUpStatus(fu.id, 'concluida')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Concluir
                      </button>
                      <button
                        type="button"
                        onClick={() => snoozeFollowUp(fu.id, 24)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#101828] cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Adiar 24h
                      </button>
                      <button
                        type="button"
                        onClick={() => setFollowUpStatus(fu.id, 'descartada')}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Descartar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFollowUpStatus(fu.id, 'pendente')}
                      className="text-xs font-medium text-[#147D8C] hover:underline cursor-pointer"
                    >
                      Reabrir tarefa
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
