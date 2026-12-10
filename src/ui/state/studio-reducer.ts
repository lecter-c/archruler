import {
  SCENARIO_PRESETS,
  type BuildingProgramInput,
  type EdgeRole,
  type ParcelInput,
  type RegulationOverrides,
  type ZoningRulesInput,
} from '../../engine';
import type { ImarPatch } from '../../ingestion/imar-extractor';
import type { ParcelImportResult } from '../../ingestion/parcel-importer';

export type UnitProgramInput = BuildingProgramInput['units'][number];

export interface StudioState {
  parcel: ParcelInput;
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
  selectedEdge: number | null;
  presetId: string | null;
  importNotice: { kind: 'ok' | 'error'; text: string } | null;
  viewResetToken: number;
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
  | { type: 'selectEdge'; edgeIndex: number | null }
  | { type: 'importParcel'; result: ParcelImportResult }
  | { type: 'setImportNotice'; notice: StudioState['importNotice'] }
  | { type: 'applyImarPatch'; patch: ImarPatch; note: string };

function stateFromPreset(id: string, viewResetToken: number): StudioState | null {
  const preset = SCENARIO_PRESETS.find((p) => p.id === id);
  if (!preset) return null;
  const input = structuredClone(preset.input);
  return {
    parcel: input.parcel,
    zoning: input.zoning,
    program: input.program,
    selectedEdge: null,
    presetId: preset.id,
    importNotice: null,
    viewResetToken,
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
    case 'loadPreset':
      return stateFromPreset(action.id, state.viewResetToken + 1) ?? state;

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
      return custom(state, {
        parcel: {
          ...state.parcel,
          edges: state.parcel.edges.map((e) => (e.edgeIndex === action.edgeIndex ? { ...e, role: action.role } : e)),
        },
      });

    case 'setEdgeCustomSetback':
      return custom(state, {
        parcel: {
          ...state.parcel,
          edges: state.parcel.edges.map((e) => {
            if (e.edgeIndex !== action.edgeIndex) return e;
            if (action.value === undefined) {
              const { customSetbackM: _removed, ...rest } = e;
              void _removed;
              return rest;
            }
            return { ...e, customSetbackM: action.value };
          }),
        },
      });

    case 'selectEdge':
      return { ...state, selectedEdge: action.edgeIndex };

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
        selectedEdge: null,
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

    case 'setImportNotice':
      return { ...state, importNotice: action.notice };
  }
}
