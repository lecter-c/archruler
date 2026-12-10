import { z } from 'zod';

export const EdgeRoleEnum = z.enum(['front_road', 'side_neighbor', 'rear_neighbor', 'adjacent_wall']);
export type EdgeRole = z.infer<typeof EdgeRoleEnum>;

export const ParcelEdgeSchema = z.object({
  edgeIndex: z.number().int().min(0),
  role: EdgeRoleEnum,
  roadWidthM: z.number().positive().optional(),
  customSetbackM: z.number().min(0).optional(),
});
export type ParcelEdge = z.infer<typeof ParcelEdgeSchema>;

const CoordinateSchema = z.tuple([z.number(), z.number()]);

/**
 * Kenar i = vertex[i] -> vertex[(i+1) % n] (normalize edilmiş, kullanıcının verdiği sırada).
 * Kapalı poligonda (son nokta == ilk nokta) son nokta atılır.
 */
export const ParcelSchema = z
  .object({
    id: z.string(),
    il: z.string(),
    ilce: z.string(),
    mahalle: z.string(),
    ada: z.string(),
    parsel: z.string(),
    grossAreaM2: z.number().positive(),
    abandonmentAreaM2: z.number().min(0).default(0),
    coordinateSystem: z.enum(['metric_xy', 'wgs84_lnglat']).default('metric_xy'),
    polygonCoordinates: z.array(CoordinateSchema),
    edges: z.array(ParcelEdgeSchema),
  })
  .transform((p) => {
    const c = p.polygonCoordinates;
    const first = c[0];
    const last = c[c.length - 1];
    if (c.length > 1 && first && last && first[0] === last[0] && first[1] === last[1]) {
      return { ...p, polygonCoordinates: c.slice(0, -1) };
    }
    return p;
  })
  .superRefine((p, ctx) => {
    const n = p.polygonCoordinates.length;
    if (n < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['polygonCoordinates'],
        message: 'Normalize edilmiş poligon en az 3 noktadan oluşmalı',
      });
      return;
    }
    const seen = new Set<number>();
    let ok = p.edges.length === n;
    for (const e of p.edges) {
      if (seen.has(e.edgeIndex) || e.edgeIndex >= n) ok = false;
      seen.add(e.edgeIndex);
    }
    if (ok) {
      for (let i = 0; i < n; i++) if (!seen.has(i)) ok = false;
    }
    if (!ok) {
      ctx.addIssue({
        code: 'custom',
        path: ['edges'],
        message: `edges her kenar için tam bir kayıt içermeli: edgeIndex değerleri benzersiz ve tam olarak 0..${n - 1}`,
      });
    }
  });
export type Parcel = z.infer<typeof ParcelSchema>;
export type ParcelInput = z.input<typeof ParcelSchema>;
