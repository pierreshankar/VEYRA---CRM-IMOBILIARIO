import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, RotateCcw, Sparkles } from 'lucide-react';
import { matchProperties, SALVADOR_NEIGHBORHOODS } from '../../shared/aiEngine';
import { useVeyraStore } from '../hooks/useVeyraStore';
import type { IntentType, PropertyType } from '../types';
import { formatCurrencyBRL } from '../utils/format';
import { PropertyImage } from '../components/PropertyImage';

interface SmartMatchPageProps {
  onScheduleVisit: (leadId: string | undefined, propertyId: string) => void;
}

export function SmartMatchPage({ onScheduleVisit }: SmartMatchPageProps) {
  const { db, smartMatchLeadId } = useVeyraStore();
  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    smartMatchLeadId || db.leads[0]?.id || ''
  );
  const [intent, setIntent] = useState<IntentType>('comprar');
  const [budgetMax, setBudgetMax] = useState<string>('450000');
  const [neighborhood, setNeighborhood] = useState<string>('');
  const [propertyType, setPropertyType] = useState<PropertyType | ''>('Apartamento');
  const [bedrooms, setBedrooms] = useState<string>('2');
  const [nearBeach, setNearBeach] = useState<boolean>(true);

  useEffect(() => {
    if (smartMatchLeadId) {
      setSelectedLeadId(smartMatchLeadId);
    }
  }, [smartMatchLeadId]);

  useEffect(() => {
    const lead = db.leads.find((l) => l.id === selectedLeadId);
    if (!lead) return;
    setIntent(lead.interest === 'vender' || lead.interest === 'anunciar' ? 'comprar' : lead.interest);
    setBudgetMax(lead.budget_max ? String(lead.budget_max) : '');
    setNeighborhood(lead.desired_neighborhoods[0] ?? '');
    setPropertyType(lead.property_type ?? '');
    setBedrooms(lead.bedrooms_min !== null ? String(lead.bedrooms_min) : '');
    setNearBeach(lead.notes.toLowerCase().includes('praia'));
  }, [selectedLeadId, db.leads]);

  const matches = useMemo(
    () =>
      matchProperties(
        {
          intent,
          budget_min: null,
          budget_max: budgetMax ? Number(budgetMax) : null,
          desired_neighborhoods: neighborhood ? [neighborhood] : [],
          property_type: propertyType || null,
          bedrooms: bedrooms ? Number(bedrooms) : null,
          near_beach: nearBeach,
        },
        db.properties,
        8
      ),
    [intent, budgetMax, neighborhood, propertyType, bedrooms, nearBeach, db.properties]
  );

  const unavailableCount = useMemo(
    () => db.properties.filter((p) => p.availability !== 'disponivel').length,
    [db.properties]
  );

  const handleResetCriteria = () => {
    setBudgetMax('');
    setNeighborhood('');
    setPropertyType('');
    setBedrooms('');
    setNearBeach(false);
  };

  return (
    <div className="space-y-6 max-w-[1440px]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Criteria Panel */}
        <section className="lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#101828]">Critérios de busca</h2>
            <button
              type="button"
              onClick={handleResetCriteria}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#147D8C] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpar
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Carregar perfil de um cliente
            </label>
            <select
              value={selectedLeadId}
              onChange={(e) => setSelectedLeadId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:bg-white focus:outline-none"
            >
              {db.leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.budget_max ? `até ${formatCurrencyBRL(l.budget_max)}` : 'sem teto'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Finalidade</label>
              <select
                value={intent}
                onChange={(e) => setIntent(e.target.value as IntentType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="comprar">Comprar</option>
                <option value="alugar">Alugar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Quartos mín.
              </label>
              <input
                type="number"
                min="0"
                max="10"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                placeholder="Qualquer"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Orçamento máximo (R$)
            </label>
            <input
              type="number"
              min="0"
              step="10000"
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              placeholder="Sem limite"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">Bairro</label>
            <select
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
            >
              <option value="">Qualquer bairro de Salvador</option>
              {SALVADOR_NEIGHBORHOODS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Tipo de imóvel
            </label>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value as PropertyType | '')}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
            >
              <option value="">Qualquer tipo</option>
              <option value="Apartamento">Apartamento</option>
              <option value="Casa">Casa</option>
              <option value="Cobertura">Cobertura</option>
              <option value="Studio">Studio</option>
              <option value="Sala Comercial">Sala Comercial</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#101828] cursor-pointer">
            <input
              type="checkbox"
              checked={nearBeach}
              onChange={(e) => setNearBeach(e.target.checked)}
              className="h-4 w-4 rounded accent-[#147D8C]"
            />
            Priorizar imóveis próximos à praia
          </label>

          <p className="pt-2 border-t border-[#F1F5F9] text-[11px] text-[#64748B] leading-relaxed">
            O Smart Match considera apenas unidades com status <strong>Disponível</strong> ({unavailableCount} reservada(s)/vendida(s)/alugada(s) excluída(s) automaticamente).
          </p>
        </section>

        {/* Results */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#101828] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#147D8C]" />
                Imóveis compatíveis ({matches.length})
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Índice demonstrativo calculado sobre orçamento, bairro, tipo, quartos e disponibilidade
              </p>
            </div>
          </div>

          {matches.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center space-y-3">
              <p className="text-base font-bold text-[#101828]">
                Nenhum imóvel disponível atende a esses critérios
              </p>
              <p className="text-xs text-[#475569] max-w-md mx-auto leading-relaxed">
                Imóveis reservados, vendidos ou alugados nunca são recomendados como disponíveis. Experimente flexibilizar o bairro, o tipo ou aumentar levemente o orçamento máximo.
              </p>
              <button
                type="button"
                onClick={handleResetCriteria}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13253E] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Revisar todos os critérios
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {matches.map(({ property, score, reasons, gaps }) => (
                <article
                  key={property.id}
                  className="flex flex-col sm:flex-row rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
                >
                  <PropertyImage
                    src={property.image_url}
                    alt={property.image_alt}
                    neighborhood={property.neighborhood}
                    title={property.title}
                    className="sm:w-52 h-44 sm:h-auto shrink-0"
                  />
                  <div className="flex-1 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">
                            {property.code} · {property.type} · {property.neighborhood}
                          </p>
                          <h3 className="text-sm font-bold text-[#101828] mt-0.5">
                            {property.title}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-display text-lg font-bold text-[#147D8C] tabular-nums">
                            {score}%
                          </p>
                          <p className="text-[10px] text-[#64748B]">compatibilidade</p>
                        </div>
                      </div>

                      <p className="mt-2 font-display text-base font-bold text-[#0B192C] tabular-nums">
                        {formatCurrencyBRL(property.price)}
                        {property.transaction === 'aluguel' ? ' /mês' : ''}
                        <span className="ml-2 text-xs font-normal text-[#475569]">
                          · {property.area_m2}m² · {property.bedrooms}q · {property.parking_spots}v
                        </span>
                      </p>

                      <div className="mt-3 space-y-1 text-xs">
                        {reasons.map((r) => (
                          <p key={r} className="flex items-center gap-1.5 text-[#16A34A]">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{r}</span>
                          </p>
                        ))}
                        {gaps.map((g) => (
                          <p key={g} className="text-[#D97706] pl-5">
                            Ponto de atenção: {g}
                          </p>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F1F5F9]">
                      <button
                        type="button"
                        onClick={() => onScheduleVisit(selectedLeadId || undefined, property.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13253E] cursor-pointer"
                      >
                        <CalendarDays className="w-3.5 h-3.5" />
                        Agendar visita
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
