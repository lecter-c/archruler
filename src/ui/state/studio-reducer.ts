import {
  SCENARIO_PRESETS,
  applyMunicipalityPreset,
  type MunicipalityPreset,
  type BuildingProgramInput,
  type EdgeRole,
  type ParcelInput,
  type RegulationOverrides,
  type ZoningRulesInput,
} from '../../engine';
import type { ImarPatch } from '../../ingestion/imar-extractor';
import type { ParcelImportResult } from '../../ingestion/parcel-importer';
import type { Alternative, ArchRulerProject } from '../../persistence/project-schema';

export const MAX_ALTERNATIVES = 4;

export type UnitProgramInput = BuildingProgramInput['units'][number];

export interface StudioState {
  parcel: ParcelInput;
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
  selectedEdges: number[];
  presetId: string | null;
  importNotice: { kind: 'ok' | 'error'; text: string } | null;
  viewResetToken: number;
  projectId: string;
  projectName: string;
  notes: string;
  appliedPresetId: string | null;
  alternatives: Alternative[];
}

export type StudioAction =
  | { type: 'loadPreset'; id: string }
  | { type: 'setParcel'; patch: Partial<ParcelInput> }
  | { type: 'setZoning'; patch: Partial<ZoningRulesInput> }
  | { type: 'setOverride'; key: keyof RegulationOverrides; value: number | boolean | undefined }
  | { type: 'setSpecifiedSetback'; key: 'front' | 'side' | 'rear'; value: number | null }
  | { type: 'setProgram'; patch: Partial<BuildingProgramInput> }
  | { type: 'setAreaGroup'; group: 'pool' | 'nonPool'; key: string; value: number }
  | { type: 'addUnit' }
  | { type: 'updateUnit'; index: number; patch: Partial<UnitProgramInput> }
  | { type: 'removeUnit'; index: number }
  | { type: 'setEdgeRole'; edgeIndex: number; role: EdgeRole }
  | { type: 'setEdgeCustomSetback'; edgeIndex: number; value: number | undefined }
  | { type: 'setEdgesRole'; edgeIndices: number[]; role: EdgeRole }
  | { type: 'setEdgesCustomSetback'; edgeIndices: number[]; value: number | undefined }
  | { type: 'selectEdges'; edgeIndices: number[]; mode: 'replace' | 'toggle' | 'add' }
  | { type: 'importParcel'; result: ParcelImportResult }
  | { type: 'setImportNotice'; notice: StudioState['importNotice'] }
  | { type: 'applyImarPatch'; patch: ImarPatch; note: string }
  | { type: 'loadProject'; project: ArchRulerProject }
  | { type: 'newProject'; project: ArchRulerProject }
  | { type: 'renameProject'; name: string }
  | { type: 'setNotes'; notes: string }
  | { type: 'applyMunicipalityPreset'; preset: MunicipalityPreset }
  | { type: 'freezeAlternative'; label: string; id: string; createdAt: string }
  | { type: 'removeAlternative'; id: string }
  | { type: 'loadAlternative'; id: string };

function stateFromPreset(id: string, viewResetToken: number): StudioState | null {
  const preset = SCENARIO_PRESETS.find((p) => p.id === id);
  if (!preset) return null;
  const input = structuredClone(preset.input);
  return {
    parcel: input.parcel,
    zoning: input.zoning,
    program: input.program,
    selectedEdges: [],
    presetId: preset.id,
    importNotice: null,
    viewResetToken,
    projectId: '',
    projectName: 'Adsız Proje',
    notes: '',
    appliedPresetId: null,
    alternatives: [],
  };
}

export function initialStudioState(): StudioState {
  const s = stateFromPreset('standard-4', 0);
  if (!s) throw new Error('standard-4 hazır senaryosu bulunamadı');
  return s;
}

function nextUnitId(units: readonly UnitProgramInput[]): string {
  let max = 0;
  for (const u of units) {
    const m = /^B(\d+)$/.exec(u.unitId);
    if (m && m[1] !== undefined) max = Math.max(max, Number(m[1]));
  }
  return `B${max + 1}`;
}

/** Manuel değişiklik: ön ayar bağını koparır. */
function custom(state: StudioState, patch: Partial<StudioState>): StudioState {
  return { ...state, ...patch, presetId: null };
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'loadPreset': {
      const fresh = stateFromPreset(action.id, state.viewResetToken + 1);
      if (!fresh) return state;
      const { projectId, projectName, notes, alternatives } = state;
      return { ...fresh, projectId, projectName, notes, alternatives };
    }

    case 'setParcel':
      return custom(state, { parcel: { ...state.parcel, ...action.patch } });

    case 'setZoning':
      return custom(state, { zoning: { ...state.zoning, ...action.patch } });

    case 'setOverride': {
      const overrides: Record<string, unknown> = { ...(state.zoning.overrides ?? {}) };
      if (action.value === undefined) delete overrides[action.key];
      else overrides[action.key] = action.value;
      return custom(state, {
        zoning: { ...state.zoning, overrides: overrides as ZoningRulesInput['overrides'] },
      });
    }

    case 'setSpecifiedSetback':
      return custom(state, {
        zoning: {
          ...state.zoning,
          specifiedSetbacksM: { ...(state.zoning.specifiedSetbacksM ?? {}), [action.key]: action.value },
        },
      });

    case 'setProgram':
      return custom(state, { program: { ...state.program, ...action.patch } });

    case 'setAreaGroup': {
      const field = action.group === 'pool' ? 'poolExemptAreasM2' : 'nonPoolExemptAreasM2';
      return custom(state, {
        program: {
          ...state.program,
          [field]: { ...(state.program[field] ?? {}), [action.key]: action.value },
        },
      });
    }

    case 'addUnit': {
      const unit: UnitProgramInput = {
        unitId: nextUnitId(state.program.units),
        floorNumber: 1,
        netAreaM2: 100,
        grossEmsalAreaM2: 120,
        openCantileverBalconyM2: 0,
        recessedBalconyM2: 0,
      };
      return custom(state, { program: { ...state.program, units: [...state.program.units, unit] } });
    }

    case 'updateUnit':
      return custom(state, {
        program: {
          ...state.program,
          units: state.program.units.map((u, i) => (i === action.index ? { ...u, ...action.patch } : u)),
        },
      });

    case 'removeUnit':
      return custom(state, {
        program: { ...state.program, units: state.program.units.filter((_, i) => i !== action.index) },
      });

    case 'setEdgeRole':
      return studioReducer(state, { type: 'setEdgesRole', edgeIndices: [action.edgeIndex], role: action.role });

    case 'setEdgeCustomSetback':
      return studioReducer(state, {
        type: 'setEdgesCustomSetback',
        edgeIndices: [action.edgeIndex],
        value: action.value,
      });

    case 'setEdgesRole': {
      const set = new Set(action.edgeIndices);
      return custom(state, {
        parcel: {
          ...state.parcel,
          edges: state.parcel.edges.map((e) => (set.has(e.edgeIndex) ? { ...e, role: action.role } : e)),
        },
      });
    }

    case 'setEdgesCustomSetback': {
      const set = new Set(action.edgeIndices);
      return custom(state, {
        parcel: {
          ...state.parcel,
          edges: state.parcel.edges.map((e) => {
            if (!set.has(e.edgeIndex)) return e;
            if (action.value === undefined) {
              const { customSetbackM: _removed, ...rest } = e;
              void _removed;
              return rest;
            }
            return { ...e, customSetbackM: action.value };
          }),
        },
      });
    }

    case 'selectEdges': {
      const next = new Set<number>(action.mode === 'replace' ? [] : state.selectedEdges);
      for (const i of action.edgeIndices) {
        if (action.mode === 'toggle' && next.has(i)) next.delete(i);
        else next.add(i);
      }
      return { ...state, selectedEdges: [...next].sort((a, b) => a - b) };
    }

    case 'importParcel': {
      const { result } = action;
      const p = result.parcel;
      const base = `${p.il} / ${p.ilce} · Ada ${p.ada} Parsel ${p.parsel} içe aktarıldı (${result.format}, alan: ${
        result.areaSource === 'properties' ? 'tapu' : 'hesaplanan'
      })`;
      const text = result.warnings.length > 0 ? `${base} — ${result.warnings.join(' · ')}` : base;
      return {
        ...state,
        parcel: { ...p, abandonmentAreaM2: 0 },
        selectedEdges: [],
        presetId: null,
        importNotice: { kind: 'ok', text },
        viewResetToken: state.viewResetToken + 1,
      };
    }

    case 'applyImarPatch': {
      const { patch, note } = action;
      return {
        ...state,
        zoning: {
          ...state.zoning,
          ...patch.zoning,
          specifiedSetbacksM: { ...(state.zoning.specifiedSetbacksM ?? {}), ...patch.specifiedSetbacks },
          overrides: { ...(state.zoning.overrides ?? {}), ...patch.overrides },
        },
        presetId: null,
        importNotice: { kind: 'ok', text: note },
      };
    }

    case 'loadProject':
    case 'newProject': {
      const p = action.project;
      return {
        ...state,
        projectId: p.id,
        projectName: p.name,
        notes: p.notes ?? '',
        appliedPresetId: p.appliedPresetId,
        parcel: p.parcel,
        zoning: p.zoning,
        program: p.program,
        alternatives: p.alternatives ?? [],
        selectedEdges: [],
        presetId: null,
        viewResetToken: state.viewResetToken + 1,
      };
    }

    case 'renameProject':
      return { ...state, projectName: action.name };

    case 'setNotes':
      return { ...state, notes: action.notes };

    case 'applyMunicipalityPreset':
      return {
        ...state,
        zoning: applyMunicipalityPreset(state.zoning, action.preset),
        appliedPresetId: action.preset.id,
        presetId: null,
      };

    case 'freezeAlternative': {
      if (state.alternatives.length >= MAX_ALTERNATIVES) return state;
      const { id, label, createdAt } = action;
      const alt = structuredClone({ id, label, createdAt, parcel: state.parcel, zoning: state.zoning, program: state.program });
      return { ...state, alternatives: [...state.alternatives, alt] };
    }

    case 'removeAlternative':
      return { ...state, alternatives: state.alternatives.filter((a) => a.id !== action.id) };

    case 'loadAlternative': {
      const alt = state.alternatives.find((a) => a.id === action.id);
      if (!alt) return state;
      const { parcel, zoning, program } = structuredClone(alt);
      return { ...state, parcel, zoning, program, selectedEdges: [], presetId: null, viewResetToken: state.viewResetToken + 1 };
    }

    case 'setImportNotice':
      return { ...state, importNotice: action.notice };
  }
}

export function toProject(state: StudioState, updatedAt: string): ArchRulerProject {
  return {
    format: 'archruler-project',
    schemaVersion: 1,
    id: state.projectId,
    name: state.projectName,
    updatedAt,
    notes: state.notes,
    appliedPresetId: state.appliedPresetId,
    parcel: state.parcel,
    zoning: state.zoning,
    program: state.program,
    alternatives: state.alternatives,
  };
}

/** Uygulanmış şablondan sonra overrides elle değişti mi (undefined = yok sayılır). */
export function isPresetModified(zoning: ZoningRulesInput, preset: MunicipalityPreset): boolean {
  const cur: Record<string, unknown> = { ...(zoning.overrides ?? {}) };
  const ref: Record<string, unknown> = { ...(applyMunicipalityPreset(zoning, preset).overrides ?? {}) };
  return [...new Set([...Object.keys(cur), ...Object.keys(ref)])].some((k) => cur[k] !== ref[k]);
}
