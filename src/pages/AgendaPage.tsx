import { useMemo, useState } from 'react';
import {
  Ban,
  CalendarDays,
  Check,
  Clock,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import type { Appointment, AppointmentStatus } from '../types';
import { formatDateBR, formatDateTimeBR, formatTimeBR } from '../utils/format';

interface AgendaPageProps {
  onOpenNewAppointment: () => void;
  onEditAppointment: (apt: Appointment) => void;
}

export function AgendaPage({
  onOpenNewAppointment,
  onEditAppointment,
}: AgendaPageProps) {
  const { db, setAppointmentStatus, deleteAppointment } = useVeyraStore();
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | 'todas'>('todas');

  const filteredAppointments = useMemo(() => {
    return [...db.appointments]
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
      .filter((a) => (statusFilter === 'todas' ? true : a.status === statusFilter));
  }, [db.appointments, statusFilter]);

  const groupedByDate = useMemo(() => {
    const groups: Record<string, Appointment[]> = {};
    for (const apt of filteredAppointments) {
      const key = formatDateBR(apt.scheduled_at);
      if (!groups[key]) groups[key] = [];
      groups[key].push(apt);
    }
    return Object.entries(groups);
  }, [filteredAppointments]);

  const counts = useMemo(
    () => ({
      agendada: db.appointments.filter((a) => a.status === 'agendada').length,
      concluida: db.appointments.filter((a) => a.status === 'concluida').length,
      cancelada: db.appointments.filter((a) => a.status === 'cancelada').length,
    }),
    [db.appointments]
  );

  return (
    <div className="space-y-5 max-w-[1280px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'todas', label: `Todas (${db.appointments.length})` },
              { id: 'agendada', label: `Agendadas (${counts.agendada})` },
              { id: 'concluida', label: `Concluídas (${counts.concluida})` },
              { id: 'cancelada', label: `Canceladas (${counts.cancelada})` },
            ] as { id: AppointmentStatus | 'todas'; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#0B192C] text-white'
                  : 'bg-[#F5F7FA] text-[#475569] hover:text-[#101828]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenNewAppointment}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#147D8C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F6572] whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Agendar visita
        </button>
      </div>

      {groupedByDate.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
          <CalendarDays className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
          <p className="text-base font-semibold text-[#101828]">
            Nenhum compromisso nesta visualização
          </p>
          <p className="text-xs text-[#475569] mt-1">
            Agende uma nova visita vinculando um cliente e um imóvel do catálogo.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDate.map(([dateLabel, items]) => (
            <section key={dateLabel} className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#0B192C] tabular-nums">{dateLabel}</h2>
              <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
                {items.map((apt) => {
                  const lead = db.leads.find((l) => l.id === apt.lead_id);
                  const property = db.properties.find((p) => p.id === apt.property_id);
                  const broker = db.profiles.find((p) => p.id === apt.assigned_profile_id);

                  const statusLabel =
                    apt.status === 'agendada'
                      ? 'Agendada'
                      : apt.status === 'concluida'
                        ? 'Concluída'
                        : 'Cancelada';
                  const statusColor =
                    apt.status === 'agendada'
                      ? 'text-[#147D8C]'
                      : apt.status === 'concluida'
                        ? 'text-[#16A34A]'
                        : 'text-[#DC2626]';

                  return (
                    <div
                      key={apt.id}
                      className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 hover:bg-[#F8FAFC] transition-colors"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="flex flex-col items-center justify-center rounded-lg bg-[#F5F7FA] px-3 py-2 shrink-0 tabular-nums">
                          <span className="text-sm font-bold text-[#0B192C]">
                            {formatTimeBR(apt.scheduled_at)}
                          </span>
                          <span className="text-[10px] text-[#64748B]">
                            {apt.duration_minutes} min
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[#101828]">
                              {apt.title}
                            </h3>
                            <span className={`text-[11px] font-semibold ${statusColor}`}>
                              {statusLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#475569]">
                            Cliente: <span className="font-medium text-[#101828]">{lead?.name ?? '—'}</span>
                            {' · '}
                            Imóvel: <span className="font-medium text-[#101828]">{property ? `${property.code} (${property.neighborhood})` : '—'}</span>
                            {' · '}
                            Corretor: {broker?.name ?? '—'}
                          </p>
                          {apt.notes && (
                            <p className="mt-1 text-xs text-[#64748B]">{apt.notes}</p>
                          )}
                          <p className="mt-1 text-[11px] text-[#94A3B8] inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {formatDateTimeBR(apt.scheduled_at)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {apt.status === 'agendada' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setAppointmentStatus(apt.id, 'concluida')}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#16A34A] hover:bg-[#F0FDF4] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Concluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setAppointmentStatus(apt.id, 'cancelada')}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#D97706] hover:bg-[#FFFBEB] cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Cancelar
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditAppointment(apt)}
                          className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#101828] cursor-pointer"
                          title="Editar"
                          aria-label={`Editar ${apt.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAppointment(apt.id)}
                          className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#DC2626] cursor-pointer"
                          title="Excluir"
                          aria-label={`Excluir ${apt.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
