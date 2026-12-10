import { describe, it, expect } from 'vitest';
import { MunicipalityPresetSchema, SCENARIO_PRESETS, type MunicipalityPreset } from '../../engine';
import {
  AlternativeSchema,
  ProjectFileError,
  isProjectFileText,
  parseProjectFile,
  parseProjectValue,
  serializeProject,
  type ArchRulerProject,
} from '../project-schema';
import { StorageFullError, createProjectStorage, type StorageLike } from '../project-storage';

function fakeStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function setup() {
  const storage = fakeStorage();
  let t = 0;
  let n = 0;
  const ps = createProjectStorage({
    storage,
    now: () => `2026-01-01T00:00:${String(++t).padStart(2, '0')}Z`,
    newId: () => `id${++n}`,
  });
  return { storage, ps };
}

function project(id = 'p1', name = 'Proje'): ArchRulerProject {
  const input = structuredClone(SCENARIO_PRESETS[0]!.input);
  return parseProjectValue({
    format: 'archruler-project',
    schemaVersion: 1,
    id,
    name,
    updatedAt: '2026-01-01T00:00:00Z',
    notes: '',
    appliedPresetId: null,
    parcel: input.parcel,
    zoning: input.zoning,
    program: input.program,
    alternatives: [],
  });
}

describe('project-storage', () => {
  it('kaydet-yükle turu', () => {
    const { ps } = setup();
    const saved = ps.save(project());
    expect(ps.load('p1')).toEqual(saved);
    expect(ps.load('yok')).toBeNull();
  });

  it('list updatedAt azalan', () => {
    const { ps } = setup();
    ps.save(project('a'));
    ps.save(project('b'));
    ps.save(project('a'));
    expect(ps.list().map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('saveAs yeni id, duplicate (kopya)', () => {
    const { ps } = setup();
    ps.save(project('a', 'X'));
    const b = ps.saveAs(project('a', 'X'), 'Y');
    expect(b.id).toBe('id1');
    expect(b.name).toBe('Y');
    expect(ps.duplicate('a')?.name).toBe('X (kopya)');
    expect(ps.list()).toHaveLength(3);
  });

  it('remove index ve aktif kaydı da siler', () => {
    const { ps, storage } = setup();
    ps.save(project('a'));
    ps.setActiveId('a');
    ps.remove('a');
    expect(ps.list()).toEqual([]);
    expect(storage.map.has('archruler.v1.project.a')).toBe(false);
    expect(ps.getActiveId()).toBeNull();
  });

  it('active id', () => {
    const { ps } = setup();
    expect(ps.getActiveId()).toBeNull();
    ps.setActiveId('z');
    expect(ps.getActiveId()).toBe('z');
  });

  it('bozuk kayıt atlanır', () => {
    const { ps, storage } = setup();
    ps.save(project('a'));
    ps.save(project('b'));
    storage.map.set('archruler.v1.project.a', '{bozuk');
    storage.map.set('archruler.v1.project.b', '{"format":"x"}');
    expect(ps.list()).toEqual([]);
    expect(ps.load('a')).toBeNull();
    storage.map.set('archruler.v1.index', 'çöp');
    expect(ps.list()).toEqual([]);
  });

  it('kota hatası StorageFullError', () => {
    const { storage } = setup();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const ps = createProjectStorage({ storage, now: () => 't', newId: () => 'i' });
    expect(() => ps.save(project())).toThrow(StorageFullError);
  });

  it('özel şablon kaydet/listele', () => {
    const { ps } = setup();
    const preset: MunicipalityPreset = MunicipalityPresetSchema.parse({
      id: 'c1',
      name: 'Özel',
      il: 'İzmir',
      ilce: 'Karşıyaka',
      sourceTitle: 'Kullanıcı',
      sourceDate: '2026-01-01',
      verificationStatus: 'user_custom',
      disclaimer: 'teyit',
      overrides: { defaultFrontSetbackM: 4 },
    });
    ps.saveCustomPreset(preset);
    expect(ps.listCustomPresets()).toEqual([preset]);
    expect(ps.listCustomPresets()[0]?.verificationStatus).toBe('user_custom');
    ps.removeCustomPreset('c1');
    expect(ps.listCustomPresets()).toEqual([]);
  });
});

describe('project-schema', () => {
  it('serialize→parse turu (alternatifler dahil)', () => {
    const p = project();
    const alt = AlternativeSchema.parse({
      id: 'alt1',
      label: 'A',
      createdAt: '2026-01-01T00:00:00Z',
      parcel: p.parcel,
      zoning: p.zoning,
      program: p.program,
    });
    const withAlt = { ...p, alternatives: [alt] };
    expect(parseProjectFile(serializeProject(withAlt))).toEqual(withAlt);
  });

  it('yanlış format/sürüm ProjectFileError', () => {
    const p = project();
    expect(() => parseProjectFile(JSON.stringify({ ...p, format: 'x' }))).toThrow(ProjectFileError);
    expect(() => parseProjectFile(JSON.stringify({ ...p, schemaVersion: 2 }))).toThrow(/schemaVersion/);
    expect(() => parseProjectFile('{')).toThrow(ProjectFileError);
  });

  it('isProjectFileText', () => {
    expect(isProjectFileText(serializeProject(project()))).toBe(true);
    expect(isProjectFileText('{"type":"FeatureCollection"}')).toBe(false);
    expect(isProjectFileText('<kml/>')).toBe(false);
  });
});
