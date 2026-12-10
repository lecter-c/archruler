import { describe, it, expect } from 'vitest';
import { computeSetbacks } from '../rules/setbacks';
import { rectParcel, zoningOf } from './fixtures';

const byEdge = (r: ReturnType<typeof computeSetbacks>, i: number) => r.edgeSetbacks.find((e) => e.edgeIndex === i)?.setbackM;
const auditOf = (r: ReturnType<typeof computeSetbacks>, id: string) => r.audit.find((a) => a.ruleId === id);

describe('computeSetbacks', () => {
  it('4 katta varsayılan çekmeler: ön 5, yan 3, arka 3', () => {
    const r = computeSetbacks(rectParcel({ w: 20, d: 30 }), zoningOf(), 4);
    expect(r.edgeSetbacks.map((e) => e.setbackM)).toEqual([5, 3, 3, 3]);
    expect(r.appliedSetbacksM).toEqual({ front: 5, side: 3, rear: 3 });
    expect(r.audit.some((a) => a.overrideApplied)).toBe(false);
  });

  it('ön bahçeye kat eki uygulanmaz; yan/arka eklenir', () => {
    const r = computeSetbacks(rectParcel({ w: 20, d: 30 }), zoningOf(), 8);
    expect(byEdge(r, 0)).toBe(5);
    expect(byEdge(r, 1)).toBe(5);
    expect(byEdge(r, 2)).toBe(5);
    expect(byEdge(r, 3)).toBe(5);
    expect(auditOf(r, 'setback.side.edge-1')?.formula).toBe('3 + (8 - 4) × 0.5 = 5');
    expect(auditOf(r, 'setback.front.edge-0')?.formula).toBe('5 = 5');
  });

  it('farklı kenarlara farklı özel çekme', () => {
    const r = computeSetbacks(rectParcel({ w: 20, d: 30, custom: [6, 2, 4, 1] }), zoningOf(), 4);
    expect(r.edgeSetbacks.map((e) => e.setbackM)).toEqual([6, 2, 4, 1]);
    expect(auditOf(r, 'setback.front.edge-0')?.overrideApplied).toBe(true);
    expect(auditOf(r, 'setback.side.edge-1')?.overrideApplied).toBe(true);
  });

  it('özel çekme PAİY varsayılanına eşitse overrideApplied false', () => {
    const r = computeSetbacks(rectParcel({ w: 20, d: 30, custom: [5, 3, 3, 3] }), zoningOf(), 4);
    expect(r.audit.some((a) => a.overrideApplied)).toBe(false);
  });

  it('adjacent_wall customSetbackM olsa bile 0', () => {
    const r = computeSetbacks(
      rectParcel({
        w: 20,
        d: 30,
        roles: ['front_road', 'adjacent_wall', 'rear_neighbor', 'adjacent_wall'],
        custom: [undefined, 9, undefined, 9],
      }),
      zoningOf({ buildingOrder: 'bitisik' }),
      8,
    );
    expect(byEdge(r, 1)).toBe(0);
    expect(byEdge(r, 3)).toBe(0);
    expect(auditOf(r, 'setback.adjacent.edge-1')?.overrideApplied).toBe(false);
    expect(byEdge(r, 2)).toBe(5);
  });

  it('birden fazla front_road kenarı ön çekme alır', () => {
    const r = computeSetbacks(
      rectParcel({ w: 20, d: 25, roles: ['front_road', 'front_road', 'rear_neighbor', 'side_neighbor'] }),
      zoningOf(),
      8,
    );
    expect(byEdge(r, 0)).toBe(5);
    expect(byEdge(r, 1)).toBe(5);
    expect(byEdge(r, 3)).toBe(5);
  });

  it('plan notu ön çekme (specifiedSetbacksM) override sayılır', () => {
    const r = computeSetbacks(rectParcel({ w: 20, d: 30 }), zoningOf({ specifiedSetbacksM: { front: 7, side: null, rear: null } }), 4);
    expect(byEdge(r, 0)).toBe(7);
    expect(auditOf(r, 'setback.front.edge-0')?.overrideApplied).toBe(true);
    expect(auditOf(r, 'setback.side.edge-1')?.overrideApplied).toBe(false);
  });

  it('kat eki oranı override edildiyse ve extra>0 ise yan/arka overrideApplied', () => {
    const z = zoningOf({ overrides: { extraSetbackPerFloorAbove4M: 1 } });
    const r8 = computeSetbacks(rectParcel({ w: 20, d: 30 }), z, 6);
    expect(byEdge(r8, 1)).toBe(5);
    expect(auditOf(r8, 'setback.side.edge-1')?.overrideApplied).toBe(true);
    expect(auditOf(r8, 'setback.front.edge-0')?.overrideApplied).toBe(false);
    const r4 = computeSetbacks(rectParcel({ w: 20, d: 30 }), z, 4);
    expect(auditOf(r4, 'setback.side.edge-1')?.overrideApplied).toBe(false);
  });

  it('maxFloors aşımı fail, değilse pass', () => {
    const over = computeSetbacks(rectParcel({ w: 20, d: 30 }), zoningOf({ maxFloors: 5 }), 6);
    expect(auditOf(over, 'setback.floors-exceed-max')?.status).toBe('fail');
    expect(auditOf(over, 'setback.floors-exceed-max')?.unit).toBe('adet');
    const ok = computeSetbacks(rectParcel({ w: 20, d: 30 }), zoningOf({ maxFloors: 5 }), 5);
    expect(auditOf(ok, 'setback.floors-exceed-max')?.status).toBe('pass');
  });

  it('yan kenar yoksa appliedSetbacksM hesaplanmış kategori değerini verir', () => {
    const r = computeSetbacks(
      rectParcel({ w: 20, d: 30, roles: ['front_road', 'adjacent_wall', 'rear_neighbor', 'adjacent_wall'] }),
      zoningOf(),
      6,
    );
    expect(r.appliedSetbacksM).toEqual({ front: 5, side: 4, rear: 4 });
  });

  it('kenar çekme kaynağı: custom, adjacent, specified, default', () => {
    const roles: ['front_road', 'adjacent_wall', 'rear_neighbor', 'side_neighbor'] = [
      'front_road', 'adjacent_wall', 'rear_neighbor', 'side_neighbor',
    ];
    const r = computeSetbacks(
      rectParcel({ w: 20, d: 30, roles, custom: [6, undefined, undefined, undefined] }),
      zoningOf({ specifiedSetbacksM: { front: null, side: 4, rear: null } }),
      4,
    );
    const src = (i: number) => r.edgeSetbacks.find((e) => e.edgeIndex === i)?.source;
    expect(src(0)).toBe('custom');
    expect(src(1)).toBe('adjacent');
    expect(src(2)).toBe('default');
    expect(src(3)).toBe('specified');
    expect(r.edgeSetbacks[0]?.overrideApplied).toBe(true);
    expect(r.edgeSetbacks[1]?.overrideApplied).toBe(false);
  });
});
