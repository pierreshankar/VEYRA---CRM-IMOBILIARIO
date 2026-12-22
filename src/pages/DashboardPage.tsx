import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Handshake,
  MessageSquareText,
  UserPlus,
} from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import {
  LEAD_STAGE_LABELS,
  LEAD_STAGES_ORDER,
  PRIORITY_LABELS,
} from '../types';
import { formatCurrencyBRL, formatDateTimeBR } from '../utils/format';

export function DashboardPage() {
  const { db, setActivePage, openConversationForLead } = useVeyraStore();

  const metrics = useMemo(() => {
    const newLeads = db.leads.filter((l) => l.stage === 'novo_lead').length;
    const pendingConversations = db.conversations.filter(
      (c) => c.status === 'aguardando_corretor' || c.unread_count > 0
    ).length;
    const activeDeals = db.leads.filter(
      (l) =>
        l.stage === 'qualificado' ||
        l.stage === 'visita_agendada' ||
        l.stage === 'proposta_enviada' ||
        l.stage === 'em_negociacao'
    ).length;
    const scheduledVisits = db.appointments.filter((a) => a.status === 'agendada').length;
    const closedSales = db.leads.filter((l) => l.stage === 'fechado').length;
    const pipelineVolume = db.leads
      .filter((l) => l.stage !== 'fechado')
      .reduce((acc, l) => acc + (l.budget_max ?? l.budget_min ?? 0), 0);

    return {
      newLeads,
      pendingConversations,
      activeDeals,
      scheduledVisits,
      closedSales,
      pipelineVolume,
    };
  }, [db.leads, db.conversations, db.appointments]);

  // Lead evolution chart derived from demo totals + recent progression
  const leadEvolutionData = useMemo(() => {
    const total = db.leads.length;
    const baseline = Math.max(4, total - 15);
    return [
      { period: 'Sem 1', leads: Math.max(3, baseline - 1), qualificados: Math.max(1, Math.floor((baseline - 1) * 0.55)) },
      { period: 'Sem 2', leads: baseline + 3, qualificados: Math.floor((baseline + 3) * 0.6) },
      { period: 'Sem 3', leads: baseline + 7, qualificados: Math.floor((baseline + 7) * 0.62) },
      { period: 'Sem 4', leads: baseline + 11, qualificados: Math.floor((baseline + 11) * 0.64) },
      { period: 'Atual', leads: total, qualificados: db.leads.filter((l) => l.stage !== 'novo_lead').length },
    ];
  }, [db.leads]);

  const funnelData = useMemo(
    () =>
      LEAD_STAGES_ORDER.map((stage) => ({
        stage: LEAD_STAGE_LABELS[stage].replace('Em atendimento', 'Atend.').replace('Proposta enviada', 'Proposta').replace('Visita agendada', 'Visita').replace('Em negociação', 'Negoc.'),
        fullStage: LEAD_STAGE_LABELS[stage],
        quantidade: db.leads.filter((l) => l.stage === stage).length,
      })),
    [db.leads]
  );

  const upcomingAppointments = useMemo(
    () =>
      db.appointments
        .filter((a) => a.status === 'agendada')
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
        .slice(0, 4),
    [db.appointments]
  );

  const priorityActions = useMemo(
    () =>
      db.follow_ups
        .filter((f) => f.status === 'pendente')
        .sort((a, b) => {
          const order = { alta: 0, media: 1, baixa: 2 };
          return order[a.priority] - order[b.priority] || a.hours_since_contact - b.hours_since_contact;
        })
        .slice(0, 4),
    [db.follow_ups]
  );

  const kpiCards = [
    {
      label: 'Novos leads',
      value: metrics.newLeads,
      helper: 'Aguardando qualificação',
      icon: UserPlus,
      onClick: () => setActivePage('clients'),
    },
    {
      label: 'Atendimentos pendentes',
      value: metrics.pendingConversations,
      helper: 'Com retorno em aberto',
      icon: MessageSquareText,
      onClick: () => setActivePage('inbox'),
    },
    {
      label: 'Negociações ativas',
      value: metrics.activeDeals,
      helper: `${formatCurrencyBRL(metrics.pipelineVolume)} estimados`,
      icon: Handshake,
      onClick: () => setActivePage('funnel'),
    },
    {
      label: 'Visitas agendadas',
      value: metrics.scheduledVisits,
      helper: 'Próximos compromissos',
      icon: CalendarDays,
      onClick: () => setActivePage('agenda'),
    },
    {
      label: 'Vendas concluídas',
      value: metrics.closedSales,
      helper: 'Oportunidades fechadas',
      icon: CheckCircle2,
      onClick: () => setActivePage('funnel'),
    },
  ];

  return (
    <div className="space-y-6 max-w-[1440px]">
      {/* KPI row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4" aria-label="Indicadores principais">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="text-left rounded-xl border border-[#E2E8F0] bg-white p-4 hover:border-[#147D8C]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[#475569]">
                <span className="text-xs font-medium truncate">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[#147D8C] shrink-0" strokeWidth={1.8} />
              </div>
              <p className="mt-2.5 font-display text-2xl font-bold text-[#101828] tabular-nums">
                {kpi.value}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] truncate tabular-nums">
                {kpi.helper}
              </p>
            </button>
          );
        })}
      </section>

      {/* Charts row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#101828]">Evolução de leads</h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Total de oportunidades captadas versus qualificadas no período demonstrativo
              </p>
            </div>
            <span className="text-xs font-medium text-[#147D8C] tabular-nums whitespace-nowrap">
              {db.leads.length} leads no CRM
            </span>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={leadEvolutionData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="veyraLeadsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#147D8C" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#147D8C" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(11,25,44,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="leads"
                  name="Total de leads"
                  stroke="#0B192C"
                  strokeWidth={2}
                  fill="url(#veyraLeadsFill)"
                />
                <Area
                  type="monotone"
                  dataKey="qualificados"
                  name="Em atendimento / avançados"
                  stroke="#147D8C"
                  strokeWidth={2}
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#101828]">Funil comercial</h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Distribuição atual por etapa no Kanban
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('funnel')}
              className="text-xs font-medium text-[#147D8C] hover:underline whitespace-nowrap cursor-pointer"
            >
              Abrir funil
            </button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={funnelData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  width={78}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [value ?? 0, 'Oportunidades']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullStage ?? ''
                  }
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="quantidade"
                  fill="#147D8C"
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom lists */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Priority Actions */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-[#101828]">
                Ações prioritárias do copiloto
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Recomendações geradas a partir de conversas pendentes
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('follow-ups')}
              className="text-xs font-medium text-[#147D8C] hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver todas
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {priorityActions.length === 0 ? (
              <div className="p-6 text-sm text-[#475569]">
                Nenhuma pendência prioritária no momento.
              </div>
            ) : (
              priorityActions.map((fu) => {
                const lead = db.leads.find((l) => l.id === fu.lead_id);
                if (!lead) return null;
                return (
                  <div
                    key={fu.id}
                    className="flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-[#101828] truncate">
                          {lead.name}
                        </span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span
                          className={`font-medium ${
                            fu.priority === 'alta'
                              ? 'text-[#DC2626]'
                              : fu.priority === 'media'
                                ? 'text-[#D97706]'
                                : 'text-[#475569]'
                          }`}
                        >
                          {PRIORITY_LABELS[fu.priority]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                        {fu.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openConversationForLead(lead.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B192C] hover:border-[#147D8C] hover:text-[#147D8C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Atender
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Upcoming Appointments */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-[#101828]">Próximos compromissos</h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Visitas confirmadas e vinculadas ao catálogo
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('agenda')}
              className="text-xs font-medium text-[#147D8C] hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver agenda
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {upcomingAppointments.length === 0 ? (
              <div className="p-6 text-sm text-[#475569]">
                Nenhuma visita agendada no momento.
              </div>
            ) : (
              upcomingAppointments.map((apt) => {
                const lead = db.leads.find((l) => l.id === apt.lead_id);
                const property = db.properties.find((p) => p.id === apt.property_id);
                return (
                  <div
                    key={apt.id}
                    className="flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#101828] truncate">
                        {apt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#475569] truncate">
                        {lead?.name ?? 'Cliente'} · {property?.neighborhood ?? 'Salvador'} ({property?.code ?? '—'})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#0B192C] tabular-nums whitespace-nowrap shrink-0">
                      <Clock className="w-3.5 h-3.5 text-[#147D8C]" />
                      {formatDateTimeBR(apt.scheduled_at)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
