import { createInitialDemoData } from '../data/demoData';
import type { VeyraDatabase } from '../types';

const STORAGE_KEY = 'veyra_crm_demo_db_v1';

/**
 * Camada de repositório desacoplada da UI.
 * Permite substituir a persistência local por Supabase (PostgreSQL + RLS)
 * mapeando diretamente as tabelas:
 * organizations, profiles, leads, properties, conversations,
 * messages, ai_analyses, appointments e follow_ups.
 */
export interface VeyraRepository {
  readonly driver: 'local' | 'supabase';
  load(): VeyraDatabase;
  save(data: VeyraDatabase): void;
  reset(): VeyraDatabase;
}

class LocalStorageVeyraRepository implements VeyraRepository {
  readonly driver = 'local' as const;

  load(): VeyraDatabase {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createInitialDemoData();
        this.save(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw) as Partial<VeyraDatabase>;
      if (
        !parsed ||
        !Array.isArray(parsed.leads) ||
        !Array.isArray(parsed.properties) ||
        !Array.isArray(parsed.conversations) ||
        !Array.isArray(parsed.messages)
      ) {
        const seeded = createInitialDemoData();
        this.save(seeded);
        return seeded;
      }
      return parsed as VeyraDatabase;
    } catch {
      return createInitialDemoData();
    }
  }

  save(data: VeyraDatabase): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors in restricted iframe sandboxes
    }
  }

  reset(): VeyraDatabase {
    const fresh = createInitialDemoData();
    this.save(fresh);
    return fresh;
  }
}

export const veyraRepository: VeyraRepository = new LocalStorageVeyraRepository();

export const SUPABASE_TABLES_BLUEPRINT = [
  { table: 'organizations', description: 'Dados da imobiliária e configurações multi-tenant' },
  { table: 'profiles', description: 'Corretores, gestores e CRECI vinculados à organização' },
  { table: 'leads', description: 'CRM, estágio do funil, critérios declarados e prioridade' },
  { table: 'properties', description: 'Catálogo de imóveis, preços, características e status' },
  { table: 'conversations', description: 'Canais de atendimento, pendências e modo assistido' },
  { table: 'messages', description: 'Histórico completo de mensagens enviadas e recebidas' },
  { table: 'ai_analyses', description: 'Estruturas validadas do copiloto e justificativas' },
  { table: 'appointments', description: 'Agenda de visitas vinculadas a cliente e imóvel' },
  { table: 'follow_ups', description: 'Tarefas de acompanhamento e mensagens sugeridas' },
];
