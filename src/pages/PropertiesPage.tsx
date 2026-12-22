import { useMemo, useState } from 'react';
import {
  BedDouble,
  Car,
  LayoutGrid,
  List,
  Maximize2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import {
  AVAILABILITY_LABELS,
  type Property,
  type PropertyAvailability,
  type PropertyType,
  type TransactionType,
} from '../types';
import { SALVADOR_NEIGHBORHOODS } from '../../shared/aiEngine';
import { formatCurrencyBRL } from '../utils/format';
import { PropertyImage } from '../components/PropertyImage';

interface PropertiesPageProps {
  onOpenNewProperty: () => void;
  onEditProperty: (property: Property) => void;
  onScheduleVisit: (propertyId: string) => void;
}

export function PropertiesPage({
  onOpenNewProperty,
  onEditProperty,
  onScheduleVisit,
}: PropertiesPageProps) {
  const { db, deleteProperty } = useVeyraStore();
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [neighborhoodFilter, setNeighborhoodFilter] = useState('todos');
  const [typeFilter, setTypeFilter] = useState<PropertyType | 'todos'>('todos');
  const [transactionFilter, setTransactionFilter] = useState<TransactionType | 'todos'>('todos');
  const [availabilityFilter, setAvailabilityFilter] = useState<PropertyAvailability | 'todos'>('todos');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.properties.filter((p) => {
      if (neighborhoodFilter !== 'todos' && p.neighborhood !== neighborhoodFilter) return false;
      if (typeFilter !== 'todos' && p.type !== typeFilter) return false;
      if (transactionFilter !== 'todos' && p.transaction !== transactionFilter) return false;
      if (availabilityFilter !== 'todos' && p.availability !== availabilityFilter) return false;
      if (q) {
        const hay = `${p.code} ${p.title} ${p.neighborhood} ${p.type} ${p.features.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [db.properties, searchQuery, neighborhoodFilter, typeFilter, transactionFilter, availabilityFilter]);

  const selectedProperty = useMemo(
    () => db.properties.find((p) => p.id === selectedPropertyId) ?? null,
    [db.properties, selectedPropertyId]
  );

  const availabilityTextColor = (a: PropertyAvailability) => {
    if (a === 'disponivel') return 'text-[#16A34A]';
    if (a === 'reservado') return 'text-[#D97706]';
    return 'text-[#475569]';
  };

  return (
    <div className="space-y-5 max-w-[1440px]">
      {/* Toolbar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por código, título, bairro ou diferencial..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-[#475569]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  viewMode === 'table' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-[#475569]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Tabela
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenNewProperty}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#147D8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F6572] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo imóvel
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#F1F5F9]">
          <select
            value={neighborhoodFilter}
            onChange={(e) => setNeighborhoodFilter(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
          >
            <option value="todos">Todos os bairros</option>
            {SALVADOR_NEIGHBORHOODS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as PropertyType | 'todos')}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
          >
            <option value="todos">Todos os tipos</option>
            <option value="Apartamento">Apartamento</option>
            <option value="Casa">Casa</option>
            <option value="Cobertura">Cobertura</option>
            <option value="Studio">Studio</option>
            <option value="Sala Comercial">Sala Comercial</option>
          </select>

          <select
            value={transactionFilter}
            onChange={(e) => setTransactionFilter(e.target.value as TransactionType | 'todos')}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
          >
            <option value="todos">Venda e aluguel</option>
            <option value="venda">Somente venda</option>
            <option value="aluguel">Somente aluguel</option>
          </select>

          <select
            value={availabilityFilter}
            onChange={(e) =>
              setAvailabilityFilter(e.target.value as PropertyAvailability | 'todos')
            }
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#101828] focus:border-[#147D8C] focus:outline-none"
          >
            <option value="todos">Qualquer status</option>
            <option value="disponivel">Disponível</option>
            <option value="reservado">Reservado</option>
            <option value="vendido">Vendido</option>
            <option value="alugado">Alugado</option>
          </select>
        </div>
      </div>

      {filteredProperties.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
          <p className="text-base font-semibold text-[#101828]">Nenhum imóvel encontrado</p>
          <p className="text-xs text-[#475569] mt-1">
            Revise os filtros aplicados ou cadastre uma nova unidade em Salvador.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredProperties.map((prop) => (
            <article
              key={prop.id}
              onClick={() => setSelectedPropertyId(prop.id)}
              className="group flex flex-col rounded-xl border border-[#E2E8F0] bg-white overflow-hidden hover:border-[#147D8C]/60 transition-colors cursor-pointer"
            >
              <div className="relative overflow-hidden">
                <PropertyImage
                  src={prop.image_url}
                  alt={prop.image_alt}
                  title={prop.title}
                  neighborhood={prop.neighborhood}
                  className="h-44 w-full transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>
                    {prop.code} · {prop.type}
                  </span>
                  <span className={`font-semibold ${availabilityTextColor(prop.availability)}`}>
                    {AVAILABILITY_LABELS[prop.availability]}
                  </span>
                </div>

                <h3 className="mt-1.5 text-sm font-bold text-[#101828] line-clamp-2 leading-snug">
                  {prop.title}
                </h3>

                <p className="mt-1 text-xs text-[#475569]">
                  {prop.neighborhood}, {prop.city}
                </p>

                <p className="mt-3 font-display text-lg font-bold text-[#0B192C] tabular-nums">
                  {formatCurrencyBRL(prop.price)}
                  {prop.transaction === 'aluguel' && (
                    <span className="text-xs font-normal text-[#475569]"> /mês</span>
                  )}
                </p>

                <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center gap-4 text-xs text-[#475569] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Maximize2 className="w-3.5 h-3.5 text-[#64748B]" />
                    {prop.area_m2}m²
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5 text-[#64748B]" />
                    {prop.bedrooms}q
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Car className="w-3.5 h-3.5 text-[#64748B]" />
                    {prop.parking_spots}v
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Imóvel</th>
                  <th className="px-4 py-3">Bairro</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Preço</th>
                  <th className="px-4 py-3 text-right">Área</th>
                  <th className="px-4 py-3 text-right">Quartos</th>
                  <th className="px-4 py-3 text-right">Vagas</th>
                  <th className="px-4 py-3">Disponibilidade</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredProperties.map((prop) => (
                  <tr
                    key={prop.id}
                    onClick={() => setSelectedPropertyId(prop.id)}
                    className="hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#101828]">{prop.title}</p>
                      <p className="text-xs text-[#64748B]">{prop.code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569]">{prop.neighborhood}</td>
                    <td className="px-4 py-3 text-xs text-[#475569]">{prop.type}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#0B192C] text-right tabular-nums whitespace-nowrap">
                      {formatCurrencyBRL(prop.price)}
                      {prop.transaction === 'aluguel' ? '/mês' : ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569] text-right tabular-nums">
                      {prop.area_m2}m²
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569] text-right tabular-nums">
                      {prop.bedrooms}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569] text-right tabular-nums">
                      {prop.parking_spots}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`font-semibold ${availabilityTextColor(prop.availability)}`}>
                        {AVAILABILITY_LABELS[prop.availability]}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onEditProperty(prop)}
                        className="p-1.5 rounded text-[#475569] hover:text-[#101828] cursor-pointer"
                        aria-label={`Editar ${prop.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(prop.id)}
                        className="p-1.5 rounded text-[#475569] hover:text-[#DC2626] cursor-pointer"
                        aria-label={`Excluir ${prop.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Property Sheet Drawer */}
      {selectedProperty && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#0B192C]/40">
          <div className="w-full max-w-lg bg-white h-full border-l border-[#E2E8F0] shadow-xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">
                  Ficha do imóvel · {selectedProperty.code}
                </p>
                <h2 className="text-base font-bold text-[#101828] truncate">
                  {selectedProperty.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPropertyId(null)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F5F7FA] cursor-pointer"
                aria-label="Fechar ficha"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto veyra-scroll">
              <PropertyImage
                src={selectedProperty.image_url}
                alt={selectedProperty.image_alt}
                title={selectedProperty.title}
                neighborhood={selectedProperty.neighborhood}
                className="w-full h-56"
              />

              <div className="p-5 space-y-5">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#475569]">
                      {selectedProperty.neighborhood}, {selectedProperty.city} - {selectedProperty.state}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#0B192C] tabular-nums">
                      {formatCurrencyBRL(selectedProperty.price)}
                      {selectedProperty.transaction === 'aluguel' && (
                        <span className="text-sm font-normal text-[#475569]"> /mês</span>
                      )}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${availabilityTextColor(selectedProperty.availability)}`}
                  >
                    {AVAILABILITY_LABELS[selectedProperty.availability]}
                  </span>
                </div>

                <dl className="grid grid-cols-3 gap-3 border-y border-[#E2E8F0] py-4 text-xs">
                  <div>
                    <dt className="text-[#64748B]">Área privativa</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5 tabular-nums">
                      {selectedProperty.area_m2} m²
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Dormitórios</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5 tabular-nums">
                      {selectedProperty.bedrooms} ({selectedProperty.suites} suítes)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Vagas</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5 tabular-nums">
                      {selectedProperty.parking_spots}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Condomínio</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5 tabular-nums">
                      {formatCurrencyBRL(selectedProperty.condo_fee)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">IPTU/mês</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5 tabular-nums">
                      {formatCurrencyBRL(selectedProperty.iptu)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Praia</dt>
                    <dd className="font-semibold text-[#101828] mt-0.5">
                      {selectedProperty.near_beach ? 'Próximo à orla' : 'Região interna'}
                    </dd>
                  </div>
                </dl>

                <div>
                  <h3 className="text-sm font-bold text-[#101828] mb-1.5">Descrição</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {selectedProperty.description}
                  </p>
                </div>

                {selectedProperty.features.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-[#101828] mb-1.5">Diferenciais</h3>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      {selectedProperty.features.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-[#E2E8F0] p-4 flex items-center justify-between gap-2 bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(selectedProperty.id)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
              >
                Excluir
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEditProperty(selectedProperty)}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#101828] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onScheduleVisit(selectedProperty.id);
                    setSelectedPropertyId(null);
                  }}
                  className="rounded-lg bg-[#147D8C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F6572] cursor-pointer"
                >
                  Agendar visita
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/45 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-[#101828]">Remover imóvel?</h3>
            <p className="text-xs text-[#475569]">
              Este imóvel será removido do catálogo demonstrativo local.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-medium text-[#475569] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteProperty(confirmDeleteId);
                  if (selectedPropertyId === confirmDeleteId) setSelectedPropertyId(null);
                  setConfirmDeleteId(null);
                }}
                className="rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Excluir imóvel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
