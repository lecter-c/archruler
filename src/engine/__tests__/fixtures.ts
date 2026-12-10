import type { EdgeRole, ParcelInput } from '../schemas/parcel';
import type { ZoningRulesInput } from '../schemas/zoning';
import type { BuildingProgramInput } from '../schemas/program';

export type Roles = [EdgeRole, EdgeRole, EdgeRole, EdgeRole];

export const STD_ROLES: Roles = ['front_road', 'side_neighbor', 'rear_neighbor', 'side_neighbor'];

/** CCW dikdörtgen (0,0),(w,0),(w,d),(0,d): kenar0 alt, kenar1 sağ, kenar2 üst, kenar3 sol. */
export function rectParcel(opts: {
  w: number;
  d: number;
  roles?: Roles;
  grossAreaM2?: number;
  abandonmentAreaM2?: number;
  custom?: (number | undefined)[];
}): ParcelInput {
  const roles = opts.roles ?? STD_ROLES;
  return {
    id: 'p1',
    il: 'Ankara',
    ilce: 'Çankaya',
    mahalle: 'Test',
    ada: '1',
    parsel: '1',
    grossAreaM2: opts.grossAreaM2 ?? opts.w * opts.d,
    abandonmentAreaM2: opts.abandonmentAreaM2 ?? 0,
    coordinateSystem: 'metric_xy',
    polygonCoordinates: [
      [0, 0],
      [opts.w, 0],
      [opts.w, opts.d],
      [0, opts.d],
    ],
    edges: roles.map((role, i) => ({ edgeIndex: i, role, customSetbackM: opts.custom?.[i] })),
  };
}

export function zoningOf(partial: Partial<ZoningRulesInput> = {}): ZoningRulesInput {
  return {
    buildingOrder: 'ayrik',
    taks: 0.4,
    kaks: 1.6,
    maxFloors: 8,
    yencokM: null,
    usage: 'konut',
    ...partial,
  };
}

export function programOf(partial: Partial<BuildingProgramInput> = {}): BuildingProgramInput {
  return {
    plannedFloors: 4,
    plannedFootprintM2: 0,
    units: [],
    ...partial,
  };
}
