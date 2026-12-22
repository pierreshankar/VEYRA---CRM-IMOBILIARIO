import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import {
  INTENT_LABELS,
  LEAD_STAGE_LABELS,
  LEAD_STAGES_ORDER,
  PRIORITY_LABELS,
  type LeadStage,
} from '../types';
import { formatCurrencyBRL } from '../utils/format';

export function FunnelPage() {
  const { db, moveLeadStage, openConversationForLead, setSelectedLeadIdForDrawer, setActivePage } =
    useVeyraStore();
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);

  const handleDrop = (stage: LeadStage) => {
    if (draggingLeadId) {
      const lead = db.leads.find((l) => l.id === draggingLeadId);
      if (lead && lead.stage !== stage) {
        moveLeadStage(draggingLeadId, stage);
      }
    }
    setDraggingLeadId(null);
    setDragOverStage(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <p>
          Arraste os cards entre colunas ou utilize o seletor de estágio. Todas as alterações atualizam o CRM e o Dashboard automaticamente.
        </p>
        <span className="font-semibold text-[#101828] tabular-nums">
          {db.leads.length} oportunidades no total
        </span>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 veyra-scroll min-h-[calc(100vh-12rem)]">
        {LEAD_STAGES_ORDER.map((stage) => {
          const items = db.leads.filter((l) => l.stage === stage);
          const stageVolume = items.reduce((sum, l) => sum + (l.budget_max ?? l.budget_min ?? 0), 0);
          const isOver = dragOverStage === stage;

          return (
            <div
              key={stage}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStage(stage);
              }}
              onDragLeave={() => setDragOverStage((prev) => (prev === stage ? null : prev))}
              onDrop={() => handleDrop(stage)}
              className={`flex w-[268px] shrink-0 flex-col rounded-xl border transition-colors ${
                isOver
                  ? 'border-[#147D8C] bg-[#EEF6F7]'
                  : 'border-[#E2E8F0] bg-[#EDF1F5]'
              }`}
            >
              <div className="px-3.5 py-3 border-b border-[#E2E8F0]/80">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0B192C] truncate">
                    {LEAD_STAGE_LABELS[stage]}
                  </h2>
                  <span className="text-xs font-bold text-[#147D8C] tabular-nums">
                    {items.length}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#475569] tabular-nums">
                  {stageVolume > 0 ? formatCurrencyBRL(stageVolume) : 'Sem valor informado'}
                </p>
              </div>

              <div className="flex-1 space-y-2.5 p-2.5 overflow-y-auto veyra-scroll">
                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] px-3 py-6 text-center text-[11px] text-[#64748B]">
                    Solte uma oportunidade aqui
                  </div>
                ) : (
                  items.map((lead) => {
                    const broker = db.profiles.find((p) => p.id === lead.assigned_profile_id);
                    return (
                      <div
                        key={lead.id}
                        draggable
                        onDragStart={() => setDraggingLeadId(lead.id)}
                        onDragEnd={() => {
                          setDraggingLeadId(null);
                          setDragOverStage(null);
                        }}
                        className={`rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-2.5 transition-opacity cursor-grab active:cursor-grabbing ${
                          draggingLeadId === lead.id ? 'opacity-50' : 'hover:border-[#147D8C]/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLeadIdForDrawer(lead.id);
                              setActivePage('clients');
                            }}
                            className="text-left text-sm font-semibold text-[#101828] hover:text-[#147D8C] transition-colors cursor-pointer"
                          >
                            {lead.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => openConversationForLead(lead.id)}
                            className="p-1 rounded text-[#64748B] hover:bg-[#EEF6F7] hover:text-[#147D8C] cursor-pointer"
                            title="Abrir conversa"
                            aria-label={`Conversar com ${lead.name}`}
                          >
                            <MessageSquareText className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-[11px] text-[#475569] space-y-0.5">
                          <p>
                            {INTENT_LABELS[lead.interest]}
                            {lead.property_type ? ` · ${lead.property_type}` : ''}
                          </p>
                          <p className="font-semibold text-[#0B192C] tabular-nums">
                            {lead.budget_max
                              ? `Até ${formatCurrencyBRL(lead.budget_max)}`
                              : 'Orçamento pendente'}
                          </p>
                          <p className="truncate text-[#64748B]">
                            {lead.desired_neighborhoods.length > 0
                              ? lead.desired_neighborhoods.join(', ')
                              : lead.desired_city}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                          <span
                            className={`text-[11px] font-medium ${
                              lead.priority === 'alta'
                                ? 'text-[#16A34A]'
                                : lead.priority === 'media'
                                  ? 'text-[#D97706]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {PRIORITY_LABELS[lead.priority]}
                          </span>
                          <span className="text-[11px] text-[#64748B] truncate">
                            {broker?.avatar_initials ?? 'VY'}
                          </span>
                        </div>

                        <select
                          aria-label={`Alterar estágio de ${lead.name}`}
                          value={lead.stage}
                          onChange={(e) => moveLeadStage(lead.id, e.target.value as LeadStage)}
                          className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#101828] focus:border-[#147D8C] focus:outline-none"
                        >
                          {LEAD_STAGES_ORDER.map((st) => (
                            <option key={st} value={st}>
                              {LEAD_STAGE_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
