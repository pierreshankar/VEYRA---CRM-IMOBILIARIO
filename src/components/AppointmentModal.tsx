import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import type { Appointment } from '../types';
import { toDateTimeLocalValue } from '../utils/format';

interface AppointmentModalProps {
  open: boolean;
  onClose: () => void;
  editingAppointment?: Appointment | null;
  defaultLeadId?: string;
  defaultPropertyId?: string;
}

export function AppointmentModal({
  open,
  onClose,
  editingAppointment,
  defaultLeadId,
  defaultPropertyId,
}: AppointmentModalProps) {
  const { db, addAppointment, updateAppointment } = useVeyraStore();
  const [title, setTitle] = useState('');
  const [leadId, setLeadId] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [profileId, setProfileId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [duration, setDuration] = useState('45');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingAppointment) {
      setTitle(editingAppointment.title);
      setLeadId(editingAppointment.lead_id);
      setPropertyId(editingAppointment.property_id);
      setProfileId(editingAppointment.assigned_profile_id);
      setScheduledAt(toDateTimeLocalValue(editingAppointment.scheduled_at));
      setDuration(String(editingAppointment.duration_minutes));
      setNotes(editingAppointment.notes);
    } else {
      const nextDay = new Date(Date.now() + 24 * 3600_000);
      nextDay.setHours(15, 0, 0, 0);
      setTitle('');
      setLeadId(defaultLeadId || db.leads[0]?.id || '');
      setPropertyId(
        defaultPropertyId ||
          db.properties.find((p) => p.availability === 'disponivel')?.id ||
          db.properties[0]?.id ||
          ''
      );
      setProfileId(db.settings.active_profile_id || db.profiles[0]?.id || '');
      setScheduledAt(toDateTimeLocalValue(nextDay.toISOString()));
      setDuration('45');
      setNotes('');
    }
  }, [open, editingAppointment, defaultLeadId, defaultPropertyId, db.leads, db.properties, db.profiles, db.settings.active_profile_id]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!leadId || !propertyId || !scheduledAt) {
      setError('Selecione cliente, imóvel e data/hora do compromisso.');
      return;
    }
    const property = db.properties.find((p) => p.id === propertyId);
    const computedTitle =
      title.trim() || `Visita — ${property?.title ?? 'Imóvel selecionado'}`;

    const isoDate = new Date(scheduledAt).toISOString();
    if (editingAppointment) {
      updateAppointment(editingAppointment.id, {
        title: computedTitle,
        lead_id: leadId,
        property_id: propertyId,
        assigned_profile_id: profileId,
        scheduled_at: isoDate,
        duration_minutes: Number(duration) || 45,
        notes: notes.trim(),
      });
    } else {
      addAppointment({
        title: computedTitle,
        lead_id: leadId,
        property_id: propertyId,
        assigned_profile_id: profileId,
        scheduled_at: isoDate,
        duration_minutes: Number(duration) || 45,
        status: 'agendada',
        notes: notes.trim(),
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apt-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 id="apt-modal-title" className="text-lg font-bold text-[#101828]">
            {editingAppointment ? 'Editar compromisso' : 'Agendar visita'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F5F7FA] hover:text-[#101828] cursor-pointer"
            aria-label="Fechar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Título (opcional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Gerado automaticamente a partir do imóvel"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">Cliente</label>
            <select
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
            >
              {db.leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} — {l.phone}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">Imóvel</label>
            <select
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
            >
              {db.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.neighborhood} — {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Data e horário
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Duração (min)
              </label>
              <input
                type="number"
                min="15"
                max="240"
                step="15"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Corretor responsável
            </label>
            <select
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
            >
              {db.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">Observações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pontos importantes para a visita..."
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F5F7FA] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#147D8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F6572] cursor-pointer"
            >
              {editingAppointment ? 'Salvar alterações' : 'Confirmar agenda'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
