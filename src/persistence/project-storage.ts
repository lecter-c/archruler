import { z } from 'zod';
import { MunicipalityPresetSchema, type MunicipalityPreset } from '../engine';
import { parseProjectValue, type ArchRulerProject } from './project-schema';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
}

export class StorageFullError extends Error {
  constructor() {
    super('Tarayıcı depolama alanı dolu — projeyi .archruler.json olarak dışa aktarın');
    this.name = 'StorageFullError';
  }
}

const K_INDEX = 'archruler.v1.index';
const K_ACTIVE = 'archruler.v1.active';
const K_PRESETS = 'archruler.v1.customPresets';
const kProject = (id: string) => `archruler.v1.project.${id}`;

const IndexSchema = z.array(z.object({ id: z.string(), name: z.string(), updatedAt: z.string() }));

function readJson(storage: StorageLike, key: string): unknown {
  try {
    const t = storage.getItem(key);
    return t === null ? null : JSON.parse(t);
  } catch {
    return null;
  }
}

export function createProjectStorage(deps: { storage: StorageLike; now: () => string; newId: () => string }) {
  const { storage, now, newId } = deps;

  const write = (key: string, value: string) => {
    try {
      storage.setItem(key, value);
    } catch {
      throw new StorageFullError();
    }
  };

  const readIndex = (): ProjectSummary[] => {
    const r = IndexSchema.safeParse(readJson(storage, K_INDEX));
    return r.success ? r.data : [];
  };

  const load = (id: string): ArchRulerProject | null => {
    const raw = readJson(storage, kProject(id));
    if (raw === null) return null;
    try {
      return parseProjectValue(raw);
    } catch {
      return null;
    }
  };

  const save = (p: ArchRulerProject): ArchRulerProject => {
    const saved = { ...p, updatedAt: now() };
    write(kProject(saved.id), JSON.stringify(saved));
    const index = readIndex().filter((e) => e.id !== saved.id);
    index.push({ id: saved.id, name: saved.name, updatedAt: saved.updatedAt });
    write(K_INDEX, JSON.stringify(index));
    return saved;
  };

  const remove = (id: string) => {
    storage.removeItem(kProject(id));
    write(K_INDEX, JSON.stringify(readIndex().filter((e) => e.id !== id)));
    if (storage.getItem(K_ACTIVE) === id) storage.removeItem(K_ACTIVE);
  };

  const listCustomPresets = (): MunicipalityPreset[] => {
    const raw = readJson(storage, K_PRESETS);
    if (!Array.isArray(raw)) return [];
    const out: MunicipalityPreset[] = [];
    for (const item of raw) {
      const r = MunicipalityPresetSchema.safeParse(item);
      if (r.success) out.push(r.data);
    }
    return out;
  };

  return {
    list(): ProjectSummary[] {
      // Bozuk/eksik kayıtlar listeden düşer.
      return readIndex()
        .filter((e) => load(e.id) !== null)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    },
    load,
    save,
    saveAs: (p: ArchRulerProject, name: string) => save({ ...p, id: newId(), name }),
    duplicate(id: string): ArchRulerProject | null {
      const p = load(id);
      return p ? save({ ...p, id: newId(), name: `${p.name} (kopya)` }) : null;
    },
    remove,
    getActiveId: () => storage.getItem(K_ACTIVE),
    setActiveId(id: string | null) {
      if (id === null) storage.removeItem(K_ACTIVE);
      else write(K_ACTIVE, id);
    },
    listCustomPresets,
    saveCustomPreset(preset: MunicipalityPreset) {
      const rest = listCustomPresets().filter((p) => p.id !== preset.id);
      write(K_PRESETS, JSON.stringify([...rest, { ...preset, verificationStatus: 'user_custom' }]));
    },
    removeCustomPreset(id: string) {
      write(K_PRESETS, JSON.stringify(listCustomPresets().filter((p) => p.id !== id)));
    },
  };
}
export type ProjectStorage = ReturnType<typeof createProjectStorage>;
