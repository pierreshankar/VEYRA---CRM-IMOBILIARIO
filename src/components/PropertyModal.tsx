import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import { SALVADOR_NEIGHBORHOODS } from '../../shared/aiEngine';
import type {
  Property,
  PropertyAvailability,
  PropertyType,
  TransactionType,
} from '../types';

const DEFAULT_PROPERTY_IMAGES: Record<PropertyType, string> = {
  Apartamento: '/src/assets/images/salvador_barra_apt_1797909420354.jpg',
  Casa: '/src/assets/images/salvador_stella_house_1797909421436.jpg',
  Cobertura: '/src/assets/images/salvador_rio_vermelho_loft_1797909421057.jpg',
  Studio: '/src/assets/images/salvador_ondina_suite_1797909422642.jpg',
  'Sala Comercial': '/src/assets/images/salvador_horto_luxury_1797909421246.jpg',
};

interface PropertyModalProps {
  open: boolean;
  onClose: () => void;
  editingProperty?: Property | null;
}

export function PropertyModal({ open, onClose, editingProperty }: PropertyModalProps) {
  const { db, addProperty, updateProperty } = useVeyraStore();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [neighborhood, setNeighborhood] = useState('Barra');
  const [transaction, setTransaction] = useState<TransactionType>('venda');
  const [type, setType] = useState<PropertyType>('Apartamento');
  const [availability, setAvailability] = useState<PropertyAvailability>('disponivel');
  const [price, setPrice] = useState('');
  const [condoFee, setCondoFee] = useState('');
  const [iptu, setIptu] = useState('');
  const [areaM2, setAreaM2] = useState('68');
  const [bedrooms, setBedrooms] = useState('2');
  const [suites, setSuites] = useState('1');
  const [bathrooms, setBathrooms] = useState('2');
  const [parkingSpots, setParkingSpots] = useState('1');
  const [nearBeach, setNearBeach] = useState(true);
  const [featuresText, setFeaturesText] = useState('Varanda, Elevador');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingProperty) {
      setCode(editingProperty.code);
      setTitle(editingProperty.title);
      setNeighborhood(editingProperty.neighborhood);
      setTransaction(editingProperty.transaction);
      setType(editingProperty.type);
      setAvailability(editingProperty.availability);
      setPrice(String(editingProperty.price));
      setCondoFee(editingProperty.condo_fee ? String(editingProperty.condo_fee) : '');
      setIptu(editingProperty.iptu ? String(editingProperty.iptu) : '');
      setAreaM2(String(editingProperty.area_m2));
      setBedrooms(String(editingProperty.bedrooms));
      setSuites(String(editingProperty.suites));
      setBathrooms(String(editingProperty.bathrooms));
      setParkingSpots(String(editingProperty.parking_spots));
      setNearBeach(editingProperty.near_beach);
      setFeaturesText(editingProperty.features.join(', '));
      setDescription(editingProperty.description);
    } else {
      const nextNum = 101 + db.properties.length;
      setCode(`VY-${nextNum}`);
      setTitle('');
      setNeighborhood('Barra');
      setTransaction('venda');
      setType('Apartamento');
      setAvailability('disponivel');
      setPrice('440000');
      setCondoFee('650');
      setIptu('180');
      setAreaM2('68');
      setBedrooms('2');
      setSuites('1');
      setBathrooms('2');
      setParkingSpots('1');
      setNearBeach(true);
      setFeaturesText('Varanda, Portaria 24h');
      setDescription('');
    }
  }, [open, editingProperty, db.properties.length]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !price || Number(price) <= 0) {
      setError('Informe título e valor válido para o imóvel.');
      return;
    }

    const payload = {
      code: code.trim() || `VY-${Date.now().toString().slice(-3)}`,
      title: title.trim(),
      description:
        description.trim() ||
        `Imóvel cadastrado em ${neighborhood}, Salvador — disponível para atendimento demonstrativo.`,
      neighborhood,
      city: 'Salvador',
      state: 'BA',
      transaction,
      price: Number(price),
      condo_fee: condoFee ? Number(condoFee) : null,
      iptu: iptu ? Number(iptu) : null,
      area_m2: Number(areaM2) || 0,
      bedrooms: Number(bedrooms) || 0,
      suites: Number(suites) || 0,
      bathrooms: Number(bathrooms) || 1,
      parking_spots: Number(parkingSpots) || 0,
      type,
      availability,
      near_beach: nearBeach,
      features: featuresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      image_url: editingProperty?.image_url || DEFAULT_PROPERTY_IMAGES[type],
      image_alt: `${type} em ${neighborhood}, Salvador`,
    };

    if (editingProperty) {
      updateProperty(editingProperty.id, payload);
    } else {
      addProperty(payload);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="property-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 id="property-modal-title" className="text-lg font-bold text-[#101828]">
            {editingProperty ? 'Editar imóvel' : 'Cadastrar imóvel'}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Código</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Título do imóvel *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Apartamento 2 quartos com varanda"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Bairro</label>
              <select
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                {SALVADOR_NEIGHBORHOODS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PropertyType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="Apartamento">Apartamento</option>
                <option value="Casa">Casa</option>
                <option value="Cobertura">Cobertura</option>
                <option value="Studio">Studio</option>
                <option value="Sala Comercial">Sala Comercial</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Finalidade</label>
              <select
                value={transaction}
                onChange={(e) => setTransaction(e.target.value as TransactionType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="venda">Venda</option>
                <option value="aluguel">Aluguel</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Valor (R$) *
              </label>
              <input
                type="number"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Condomínio</label>
              <input
                type="number"
                min="0"
                value={condoFee}
                onChange={(e) => setCondoFee(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">IPTU/mês</label>
              <input
                type="number"
                min="0"
                value={iptu}
                onChange={(e) => setIptu(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Área (m²)</label>
              <input
                type="number"
                min="1"
                value={areaM2}
                onChange={(e) => setAreaM2(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Quartos</label>
              <input
                type="number"
                min="0"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Suítes</label>
              <input
                type="number"
                min="0"
                value={suites}
                onChange={(e) => setSuites(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Banheiros</label>
              <input
                type="number"
                min="1"
                value={bathrooms}
                onChange={(e) => setBathrooms(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">Vagas</label>
              <input
                type="number"
                min="0"
                value={parkingSpots}
                onChange={(e) => setParkingSpots(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-[#101828] mb-1">
                Disponibilidade
              </label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as PropertyAvailability)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
              >
                <option value="disponivel">Disponível</option>
                <option value="reservado">Reservado</option>
                <option value="vendido">Vendido</option>
                <option value="alugado">Alugado</option>
              </select>
            </div>
            <label className="flex items-center gap-2.5 text-sm text-[#101828] pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={nearBeach}
                onChange={(e) => setNearBeach(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#147D8C]"
              />
              Localizado próximo à praia
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">
              Diferenciais (separados por vírgula)
            </label>
            <input
              type="text"
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#101828] focus:border-[#147D8C] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#101828] mb-1">Descrição</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
              {editingProperty ? 'Salvar alterações' : 'Cadastrar imóvel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
