import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import {
  LEAD_STAGE_LABELS,
  LEAD_STAGES_ORDER,
  type IntentType,
  type Lead,
  type LeadStage,
  type PriorityLevel,
  type PropertyType,
} from '../types';
import { SALVADOR_NEIGHBORHOODS } from '../../shared/aiEngine';

interface LeadModalProps {
  open: boolean;
  onClose: () => void;
  editingLead?: Lead | null;
}

export function LeadModal({ open, onClose, editingLead }: LeadModalProps) {
  const { db, addLead, updateLead } = useVeyraStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [origin, setOrigin] = useState('WhatsApp');
  const [stage, setStage] = useState<LeadStage>('novo_lead');
  const [interest, setInterest] = useState<IntentType>('comprar');
  const [priority, setPriority] = useState<PriorityLevel>('media');
  const [assignedProfileId, setAssignedProfileId] = useState(db.profiles[0]?.id ?? '');
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType | ''>('Apartamento');
  const [bedroomsMin, setBedroomsMin] = useState('2');
  const [neighborhoodsText, setNeighborhoodsText] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [timeline, setTimeline] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingLead) {
      setName(editingLead.name);
      setPhone(editingLead.phone);
      setEmail(editingLead.email ?? '');
      setOrigin(editingLead.origin);
      setStage(editingLead.stage);
      setInterest(editingLead.interest);
      setPriority(editingLead.priority);
      setAssignedProfileId(editingLead.assigned_profile_id);
      setBudgetMin(editingLead.budget_min ? String(editingLead.budget_min) : '');
      setBudgetMax(editingLead.budget_max ? String(editingLead.budget_max) : '');
      setPropertyType(editingLead.property_type ?? '');
      setBedroomsMin(editingLead.bedrooms_min !== null ? String(editingLead.bedrooms_min) : '');
      setNeighborhoodsText(editingLead.desired_neighborhoods.join(', '));
      setPaymentMethod(editingLead.payment_method ?? '');
      setTimeline(editingLead.timeline ?? '');
      setNotes(editingLead.notes);
    } else {
      setName('');
      setPhone('(71) 99000-');
      setEmail('');
      setOrigin('WhatsApp');
      setStage('novo_lead');
      setInterest('comprar');
      setPriority('media');
      setAssignedProfileId(db.settings.active_profile_id || db.profiles[0]?.id || '');
      setBudgetMin('');
      setBudgetMax('');
      setPropertyType('Apartamento');
      setBedroomsMin('2');
      setNeighborhoodsText('');
      setPaymentMethod('');
      setTimeline('');
      setNotes('');
    }
  }, [open, editingLead, db.profiles, db.settings.active_profile_id]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome do cliente.');
      return;
    }
    if (!phone.trim()) {
      setError('Informe um telefone fictício para contato.');
      return;
    }

    const parsedNeighborhoods = neighborhoodsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      origin,
      stage,
      interest,
      priority,
      assigned_profile_id: assignedProfileId,
      budget_min: budgetMin ? Number(budgetMin) : null,
      budget_max: budgetMax ? Number(budgetMax) : null,
      desired_neighborhoods: parsedNeighborhoods,
      desired_city: 'Salvador',
      property_type: propertyType || null,
      bedrooms_min: bedroomsMin !== '' ? Number(bedroomsMin) : null,
      payment_method: paymentMethod.trim() || null,
      timeline: timeline.trim() || null,
      notes: notes.trim(),
    };

    if (editingLead) {
      updateLead(editingLead.id, payload);
    } else {
      addLead(payload);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <div>
            <h2 id="lead-modal-title" className="text-lg font-bold text-[#101828]">
              {editingLead ? 'Editar cliente' : 'Cadastrar novo lead'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Utilize apenas dados fictícios neste piloto demonstrativo.
            </p>
          </div>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Nome completo *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Clara Menezes"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Telefone (fictício) *
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(71) 99000-0000"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                E-mail (opcional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@exemplo.com.br"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Origem do lead
              </label>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="WhatsApp">WhatsApp</option>
                <option value="Portal ZAP">Portal ZAP</option>
                <option value="VivaReal">VivaReal</option>
                <option value="Instagram">Instagram</option>
                <option value="Site Veyra">Site Veyra</option>
                <option value="Indicação">Indicação</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Estágio no funil
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as LeadStage)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                {LEAD_STAGES_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {LEAD_STAGE_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Interesse principal
              </label>
              <select
                value={interest}
                onChange={(e) => setInterest(e.target.value as IntentType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="comprar">Comprar</option>
                <option value="alugar">Alugar</option>
                <option value="vender">Vender</option>
                <option value="anunciar">Anunciar imóvel</option>
                <option value="indefinido">A definir</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Corretor responsável
              </label>
              <select
                value={assignedProfileId}
                onChange={(e) => setAssignedProfileId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                {db.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Prioridade
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="alta">Alta intenção</option>
                <option value="media">Média intenção</option>
                <option value="baixa">Baixa intenção</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Orçamento mínimo (R$)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={budgetMin}
                onChange={(e) => setBudgetMin(e.target.value)}
                placeholder="Ex.: 350000"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Orçamento máximo (R$)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="Ex.: 450000"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Tipo de imóvel desejado
              </label>
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value as PropertyType | '')}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="">Indiferente</option>
                <option value="Apartamento">Apartamento</option>
                <option value="Casa">Casa</option>
                <option value="Cobertura">Cobertura</option>
                <option value="Studio">Studio</option>
                <option value="Sala Comercial">Sala Comercial</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Quartos mínimos
              </label>
              <input
                type="number"
                min="0"
                max="10"
                value={bedroomsMin}
                onChange={(e) => setBedroomsMin(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Bairros desejados em Salvador (separados por vírgula)
            </label>
            <input
              type="text"
              value={neighborhoodsText}
              onChange={(e) => setNeighborhoodsText(e.target.value)}
              placeholder={`Ex.: ${SALVADOR_NEIGHBORHOODS.slice(0, 3).join(', ')}`}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Forma de pagamento
              </label>
              <input
                type="text"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                placeholder="Ex.: Financiamento + FGTS"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Prazo de negociação
              </label>
              <input
                type="text"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                placeholder="Ex.: Até 60 dias"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Observações comerciais
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Resumo das preferências ou próximos passos..."
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F5F7FA] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#147D8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F6572] transition-colors cursor-pointer"
            >
              {editingLead ? 'Salvar alterações' : 'Cadastrar cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
