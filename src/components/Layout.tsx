import { useState, type ReactNode } from 'react';
import {
  Building2,
  CalendarDays,
  Clock,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Plug,
  Plus,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useVeyraStore } from '../hooks/useVeyraStore';
import type { AppPage } from '../types';
import { getInitials } from '../utils/format';
import { BrandMark } from './BrandMark';

interface NavItem {
  id: AppPage;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inbox', label: 'Central de Atendimento', icon: MessageSquareText },
  { id: 'channels', label: 'Canais & Automação', icon: Plug },
  { id: 'clients', label: 'CRM de Clientes', icon: Users },
  { id: 'funnel', label: 'Funil de Vendas', icon: Kanban },
  { id: 'properties', label: 'Imóveis', icon: Building2 },
  { id: 'smart-match', label: 'Smart Match', icon: Sparkles },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'follow-ups', label: 'Follow-up', icon: Clock },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

const PAGE_TITLES: Record<AppPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Comercial',
    subtitle: 'Indicadores sincronizados com os atendimentos e funil',
  },
  inbox: {
    title: 'Central de Atendimento',
    subtitle: 'Mensagens de Gmail, Instagram, WhatsApp e portais com apoio de IA',
  },
  channels: {
    title: 'Canais & Automação',
    subtitle: 'Conecte contas por perfil e gerencie respostas automáticas',
  },
  clients: {
    title: 'CRM de Clientes',
    subtitle: 'Base pesquisável de leads, critérios e histórico',
  },
  funnel: {
    title: 'Funil de Vendas',
    subtitle: 'Acompanhamento de oportunidades por estágio comercial',
  },
  properties: {
    title: 'Catálogo de Imóveis',
    subtitle: 'Carteira demonstrativa em Salvador, Bahia',
  },
  'smart-match': {
    title: 'Smart Match',
    subtitle: 'Cruzamento objetivo entre critérios do cliente e imóveis disponíveis',
  },
  agenda: {
    title: 'Agenda de Visitas',
    subtitle: 'Compromissos vinculados a clientes e imóveis',
  },
  'follow-ups': {
    title: 'Follow-up Inteligente',
    subtitle: 'Conversas sem resposta e negociações paradas',
  },
  settings: {
    title: 'Configurações',
    subtitle: 'Perfil profissional, preferências da IA e estrutura',
  },
};

interface LayoutProps {
  children: ReactNode;
  onQuickNewLead: () => void;
}

export function Layout({ children, onQuickNewLead }: LayoutProps) {
  const { db, activePage, setActivePage, googleUser, handleGoogleSignOut } = useVeyraStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const unreadTotal = db.conversations.reduce((sum, c) => sum + c.unread_count, 0);
  const pendingFollowUps = db.follow_ups.filter((f) => f.status === 'pendente').length;

  const displayName = googleUser?.displayName || googleUser?.email || 'Corretor';
  const displayEmail = googleUser?.email || db.settings.organization_name;
  const displayInitials = getInitials(displayName);

  const meta = PAGE_TITLES[activePage];

  const handleSelectPage = (page: AppPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F5F7FA] text-[#101828]">
      {mobileMenuOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-[#0B192C]/50 lg:hidden cursor-pointer"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu lateral"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col bg-[#0B192C] text-slate-200 transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-start justify-between px-5 pt-5 pb-5 border-b border-white/10">
          <BrandMark variant="light" showSlogan />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Menu principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            const counter =
              item.id === 'inbox'
                ? unreadTotal
                : item.id === 'follow-ups'
                  ? pendingFollowUps
                  : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#147D8C] text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.85} />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {counter > 0 && (
                  <span
                    className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                      isActive ? 'text-white' : 'text-[#5ED4E3]'
                    }`}
                  >
                    {counter}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-4 py-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#147D8C]/25 text-xs font-semibold text-white overflow-hidden">
              {displayInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">{displayName}</p>
              <p className="text-[11px] text-slate-400 truncate">{displayEmail}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Trocar conta / Sair
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 h-16 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#475569] hover:bg-[#F5F7FA] hover:text-[#101828] cursor-pointer"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#101828] truncate">
                {meta.title}
              </h1>
              <p className="hidden sm:block text-xs text-[#475569] truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('channels')}
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#147D8C] hover:underline whitespace-nowrap cursor-pointer"
            >
              <Plug className="w-3.5 h-3.5" />
              Gerenciar canais
            </button>
            <button
              type="button"
              onClick={onQuickNewLead}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13253E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo lead
            </button>
          </div>
        </header>

        <main
          className={`flex-1 min-w-0 ${
            activePage === 'inbox' ? 'flex flex-col overflow-hidden' : 'p-4 sm:p-6 overflow-y-auto'
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
