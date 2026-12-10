import { describe, it, expect } from 'vitest';
import { MUNICIPALITY_PRESETS, SCENARIO_PRESETS } from '../../engine';
import type { ParcelImportResult } from '../../ingestion/parcel-importer';
import { initialStudioState, isPresetModified, studioReducer, toProject, type StudioState } from '../state/studio-reducer';
import { evaluateSafely } from '../state/evaluate-safely';

const base = (): StudioState => initialStudioState();

function importResult(over: Partial<ParcelImportResult> = {}): ParcelImportResult {
  return {
    parcel: {
      id: '10-2',
      il: 'İzmir',
      ilce: 'Karşıyaka',
      mahalle: 'X',
      ada: '10',
      parsel: '2',
      grossAreaM2: 500,
      abandonmentAreaM2: 0,
      coordinateSystem: 'metric_xy',
      polygonCoordinates: [
        [0, 0],
        [10, 0],
        [10, 20],
        [5, 25],
        [0, 20],
      ],
      edges: [0, 1, 2, 3, 4].map((i) => ({ edgeIndex: i, role: i === 0 ? ('front_road' as const) : ('side_neighbor' as const) })),
    },
    format: 'geojson',
    areaSource: 'properties',
    isConcave: false,
    warnings: [],
    ...over,
  };
}

describe('studioReducer', () => {
  it('initialStudioState standard-4 preset', () => {
    const s = base();
    expect(s.presetId).toBe('standard-4');
    expect(s.selectedEdges).toEqual([]);
    expect(s.importNotice).toBeNull();
  });

  it('loadPreset presetId set eder ve girdiyi derin kopyalar', () => {
    const s = studioReducer(base(), { type: 'loadPreset', id: 'corner' });
    expect(s.presetId).toBe('corner');
    const src = SCENARIO_PRESETS.find((p) => p.id === 'corner')!;
    expect(s.parcel).toEqual(src.input.parcel);
    expect(s.parcel).not.toBe(src.input.parcel);
    expect(s.viewResetToken).toBe(base().viewResetToken + 1);
  });

  it('herhangi set* presetId yi null yapar', () => {
    const actions = [
      { type: 'setParcel', patch: { il: 'X' } },
      { type: 'setZoning', patch: { kaks: 2 } },
      { type: 'setOverride', key: 'maxExemptionRatio', value: 0.2 },
      { type: 'setSpecifiedSetback', key: 'front', value: 6 },
      { type: 'setProgram', patch: { plannedFloors: 3 } },
      { type: 'setAreaGroup', group: 'pool', key: 'floorHallsM2', value: 5 },
      { type: 'addUnit' },
      { type: 'updateUnit', index: 0, patch: { netAreaM2: 90 } },
      { type: 'removeUnit', index: 0 },
      { type: 'setEdgeRole', edgeIndex: 1, role: 'adjacent_wall' },
      { type: 'setEdgeCustomSetback', edgeIndex: 1, value: 4 },
    ] as const;
    for (const a of actions) {
      expect(studioReducer(base(), a).presetId).toBeNull();
    }
  });

  it('setOverride/setSpecifiedSetback değer yazar, undefined kaldırır', () => {
    let s = studioReducer(base(), { type: 'setOverride', key: 'maxExemptionRatio', value: 0.2 });
    expect(s.zoning.overrides?.maxExemptionRatio).toBe(0.2);
    s = studioReducer(s, { type: 'setOverride', key: 'maxExemptionRatio', value: undefined });
    expect(s.zoning.overrides?.maxExemptionRatio).toBeUndefined();
    s = studioReducer(s, { type: 'setSpecifiedSetback', key: 'side', value: 4 });
    expect(s.zoning.specifiedSetbacksM?.side).toBe(4);
  });

  it('setAreaGroup doğru grubu günceller', () => {
    const s = studioReducer(base(), { type: 'setAreaGroup', group: 'nonPool', key: 'basementParkingM2', value: 77 });
    expect(s.program.nonPoolExemptAreasM2?.basementParkingM2).toBe(77);
  });

  it('setEdgeRole doğru kenarı değiştirir', () => {
    const s = studioReducer(base(), { type: 'setEdgeRole', edgeIndex: 2, role: 'adjacent_wall' });
    expect(s.parcel.edges[2]?.role).toBe('adjacent_wall');
    expect(s.parcel.edges[0]?.role).toBe(base().parcel.edges[0]?.role);
    expect(s.parcel.edges[1]?.role).toBe(base().parcel.edges[1]?.role);
  });

  it('setEdgeCustomSetback(undefined) alanı kaldırır', () => {
    let s = studioReducer(base(), { type: 'setEdgeCustomSetback', edgeIndex: 1, value: 4 });
    expect(s.parcel.edges[1]?.customSetbackM).toBe(4);
    s = studioReducer(s, { type: 'setEdgeCustomSetback', edgeIndex: 1, value: undefined });
    expect(s.parcel.edges[1] && 'customSetbackM' in s.parcel.edges[1]).toBe(false);
  });

  it('addUnit B<n> kodu ile birim ekler', () => {
    let s = studioReducer(base(), { type: 'removeUnit', index: 0 });
    s = studioReducer(s, { type: 'updateUnit', index: 0, patch: { unitId: 'B7' } });
    s = studioReducer(s, { type: 'addUnit' });
    const added = s.program.units[s.program.units.length - 1]!;
    expect(added).toMatchObject({ unitId: 'B8', floorNumber: 1, netAreaM2: 100, grossEmsalAreaM2: 120 });
    expect(added.openCantileverBalconyM2).toBe(0);
    expect(added.recessedBalconyM2).toBe(0);
  });

  it('selectEdges replace/toggle/add sıralı ve benzersiz', () => {
    let s = studioReducer(base(), { type: 'selectEdges', edgeIndices: [3, 1, 3], mode: 'replace' });
    expect(s.selectedEdges).toEqual([1, 3]);
    s = studioReducer(s, { type: 'selectEdges', edgeIndices: [2], mode: 'add' });
    expect(s.selectedEdges).toEqual([1, 2, 3]);
    s = studioReducer(s, { type: 'selectEdges', edgeIndices: [3, 0], mode: 'toggle' });
    expect(s.selectedEdges).toEqual([0, 1, 2]);
    s = studioReducer(s, { type: 'selectEdges', edgeIndices: [], mode: 'replace' });
    expect(s.selectedEdges).toEqual([]);
  });

  it('setEdgesRole toplu rol atar', () => {
    const s = studioReducer(base(), { type: 'setEdgesRole', edgeIndices: [1, 2], role: 'adjacent_wall' });
    expect(s.parcel.edges[1]?.role).toBe('adjacent_wall');
    expect(s.parcel.edges[2]?.role).toBe('adjacent_wall');
    expect(s.parcel.edges[0]?.role).toBe(base().parcel.edges[0]?.role);
    expect(s.presetId).toBeNull();
  });

  it('setEdgesCustomSetback toplu yazar, undefined kaldırır', () => {
    let s = studioReducer(base(), { type: 'setEdgesCustomSetback', edgeIndices: [0, 1], value: 4 });
    expect(s.parcel.edges[0]?.customSetbackM).toBe(4);
    expect(s.parcel.edges[1]?.customSetbackM).toBe(4);
    s = studioReducer(s, { type: 'setEdgesCustomSetback', edgeIndices: [0, 1], value: undefined });
    expect(s.parcel.edges[0] && 'customSetbackM' in s.parcel.edges[0]).toBe(false);
    expect(s.parcel.edges[1] && 'customSetbackM' in s.parcel.edges[1]).toBe(false);
  });

  it('importParcel: parsel değişir, terk 0, zoning/program korunur, seçim ve preset sıfırlanır', () => {
    let s = studioReducer(base(), { type: 'setParcel', patch: { abandonmentAreaM2: 50 } });
    s = studioReducer(s, { type: 'selectEdges', edgeIndices: [3], mode: 'replace' });
    const zoning = s.zoning;
    const program = s.program;
    const token = s.viewResetToken;
    const out = studioReducer(s, {
      type: 'importParcel',
      result: importResult({ warnings: ['uyarı bir', 'uyarı iki'] }),
    });
    expect(out.parcel.il).toBe('İzmir');
    expect(out.parcel.polygonCoordinates).toHaveLength(5);
    expect(out.parcel.abandonmentAreaM2).toBe(0);
    expect(out.zoning).toEqual(zoning);
    expect(out.program).toEqual(program);
    expect(out.selectedEdges).toEqual([]);
    expect(out.presetId).toBeNull();
    expect(out.viewResetToken).toBe(token + 1);
    expect(out.importNotice?.kind).toBe('ok');
    expect(out.importNotice?.text).toContain('İzmir / Karşıyaka · Ada 10 Parsel 2 içe aktarıldı (geojson, alan: tapu)');
    expect(out.importNotice?.text).toContain(' — uyarı bir · uyarı iki');
  });

  it('importParcel hesaplanan alan etiketi', () => {
    const out = studioReducer(base(), { type: 'importParcel', result: importResult({ areaSource: 'computed', format: 'kml' }) });
    expect(out.importNotice?.text).toContain('(kml, alan: hesaplanan)');
    expect(out.importNotice?.text).not.toContain(' — ');
  });

  it('setImportNotice bildirimi yazar ve temizler', () => {
    let s = studioReducer(base(), { type: 'setImportNotice', notice: { kind: 'error', text: 'x' } });
    expect(s.importNotice).toEqual({ kind: 'error', text: 'x' });
    s = studioReducer(s, { type: 'setImportNotice', notice: null });
    expect(s.importNotice).toBeNull();
  });

  it('applyImarPatch yalnızca patch alanlarını değiştirir, diğerlerini korur', () => {
    const before = base();
    const out = studioReducer(before, {
      type: 'applyImarPatch',
      patch: { zoning: { taks: 0.33 }, specifiedSetbacks: { front: 7 }, overrides: { maxExemptionRatio: 0.2 } },
      note: 'imar uygulandı',
    });
    expect(out.zoning.taks).toBe(0.33);
    expect(out.zoning.kaks).toBe(before.zoning.kaks);
    expect(out.zoning.maxFloors).toBe(before.zoning.maxFloors);
    expect(out.zoning.specifiedSetbacksM?.front).toBe(7);
    expect(out.zoning.specifiedSetbacksM?.side).toBe(before.zoning.specifiedSetbacksM?.side);
    expect(out.zoning.specifiedSetbacksM?.rear).toBe(before.zoning.specifiedSetbacksM?.rear);
    expect(out.zoning.overrides?.maxExemptionRatio).toBe(0.2);
    expect(out.zoning.overrides?.balconyNetExemptionRatio).toBe(before.zoning.overrides?.balconyNetExemptionRatio);
    expect(out.parcel).toBe(before.parcel);
    expect(out.program).toBe(before.program);
    expect(out.presetId).toBeNull();
    expect(out.importNotice).toEqual({ kind: 'ok', text: 'imar uygulandı' });
  });

  it('tüm birimler silinince evaluateSafely rapor üretir, emsal 0', () => {
    let s = base();
    while (s.program.units.length > 0) s = studioReducer(s, { type: 'removeUnit', index: 0 });
    const r = evaluateSafely({ parcel: s.parcel, zoning: s.zoning, program: s.program });
    expect(r.error).toBeNull();
    expect(r.report).not.toBeNull();
    expect(r.report!.totalEmsalConsumedM2).toBe(0);
  });

  describe('proje hafızası', () => {
    const ref = MUNICIPALITY_PRESETS.find((p) => p.id === 'gaziantep-sahinbey-ref')!;

    it('toProject → loadProject turu', () => {
      let s = studioReducer(base(), { type: 'newProject', project: toProject({ ...base(), projectId: 'p1', projectName: 'A' }, 't') });
      s = studioReducer(s, { type: 'setNotes', notes: 'not' });
      const loaded = studioReducer(base(), { type: 'loadProject', project: toProject(s, 't2') });
      expect(loaded.projectId).toBe('p1');
      expect(loaded.projectName).toBe('A');
      expect(loaded.notes).toBe('not');
      expect(loaded.parcel).toEqual(s.parcel);
      expect(loaded.selectedEdges).toEqual([]);
      expect(loaded.viewResetToken).toBe(base().viewResetToken + 1);
      expect(toProject(s, 't2').updatedAt).toBe('t2');
    });

    it('renameProject / setNotes', () => {
      const s = studioReducer(studioReducer(base(), { type: 'renameProject', name: 'Yeni' }), { type: 'setNotes', notes: 'x' });
      expect(s.projectName).toBe('Yeni');
      expect(s.notes).toBe('x');
    });

    it('applyMunicipalityPreset zoning ve appliedPresetId; elle değişiklik "değiştirildi"', () => {
      let s = studioReducer(base(), { type: 'applyMunicipalityPreset', preset: ref });
      expect(s.appliedPresetId).toBe(ref.id);
      expect(s.presetId).toBeNull();
      expect(s.zoning.overrides?.minResidentialUnitGrossM2).toBe(80);
      expect(isPresetModified(s.zoning, ref)).toBe(false);
      s = studioReducer(s, { type: 'setOverride', key: 'maxExemptionRatio', value: 0.1 });
      expect(s.appliedPresetId).toBe(ref.id);
      expect(isPresetModified(s.zoning, ref)).toBe(true);
    });
  });
  describe('alternatifler', () => {
    const freeze = (s: StudioState, id: string) =>
      studioReducer(s, { type: 'freezeAlternative', label: `A ${id}`, id, createdAt: '2026-01-01T10:00:00.000Z' });

    it('freeze derin kopya alır; 4 dolunca değişmez', () => {
      let s = freeze(base(), 'a');
      expect(s.alternatives).toHaveLength(1);
      expect(s.alternatives[0]?.parcel).toEqual(s.parcel);
      expect(s.alternatives[0]?.parcel).not.toBe(s.parcel);
      s = studioReducer(s, { type: 'setZoning', patch: { kaks: 9 } });
      expect(s.alternatives[0]?.zoning.kaks).not.toBe(9);
      for (const id of ['b', 'c', 'd', 'e']) s = freeze(s, id);
      expect(s.alternatives.map((a) => a.id)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('remove', () => {
      const s = studioReducer(freeze(freeze(base(), 'a'), 'b'), { type: 'removeAlternative', id: 'a' });
      expect(s.alternatives.map((a) => a.id)).toEqual(['b']);
    });

    it('load: girdileri yükler, liste kalır, seçim ve preset sıfırlanır', () => {
      let s = freeze(base(), 'a');
      s = studioReducer(s, { type: 'setZoning', patch: { kaks: 9 } });
      s = studioReducer(s, { type: 'selectEdges', edgeIndices: [1], mode: 'replace' });
      const token = s.viewResetToken;
      s = studioReducer(s, { type: 'loadAlternative', id: 'a' });
      expect(s.zoning.kaks).not.toBe(9);
      expect(s.alternatives).toHaveLength(1);
      expect(s.presetId).toBeNull();
      expect(s.selectedEdges).toEqual([]);
      expect(s.viewResetToken).toBe(token + 1);
      expect(studioReducer(s, { type: 'loadAlternative', id: 'yok' })).toBe(s);
    });
  });
});
