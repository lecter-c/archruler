import { useCallback, useEffect, useId, useMemo, useRef, useState, type Dispatch, type PointerEvent } from 'react';
import { ParcelSchema, toLocalMetric } from '../../engine';
import type { ComplianceReport, EdgeRole, ParcelInput, Point } from '../../engine';
import type { StudioAction } from '../state/studio-reducer';
import EdgeToolbar, { type ToolbarEdge } from './EdgeToolbar';
import { CHAIN_MAX_TURN_DEG, CONCAVE_MARK_MIN_DEG } from './canvas-constants';
import NorthArrow from './NorthArrow';
import ScaleBar from './ScaleBar';
import {
  chainEdges,
  computeBBox,
  edgeLabels,
  fitViewBox,
  niceScaleLength,
  signedAreaOf,
  significantConcaveIndices,
  toScreen,
  type ViewBox,
} from './canvas-geometry';

export interface ParcelCanvasProps {
  parcel: ParcelInput;
  report: ComplianceReport | null;
  selectedEdges: readonly number[];
  interactive: boolean;
  resetToken?: number;
  dispatch?: Dispatch<StudioAction>;
}

const INK = '#111111';
const PAPER = '#FAFAFA';
const ROAD = '#E8590C';
const WARN = '#B26A00';
const PAD = 0.18;

const ROLE_ABBR: Record<EdgeRole, string> = {
  front_road: 'ÖN',
  side_neighbor: 'YAN',
  rear_neighbor: 'ARKA',
  adjacent_wall: 'BİT',
};

const LABEL_HALO = {
  paintOrder: 'stroke' as const,
  stroke: PAPER,
  strokeLinejoin: 'round' as const,
};

const pts = (poly: readonly Point[]): string => poly.map((p) => `${p[0]},${p[1]}`).join(' ');
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

interface DragState {
  startX: number;
  startY: number;
  vb: ViewBox;
  moved: boolean;
}

export default function ParcelCanvas({
  parcel,
  report,
  selectedEdges,
  interactive,
  resetToken = 0,
  dispatch,
}: ParcelCanvasProps) {
  const rawId = useId();
  const hatchId = `hatch-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [hover, setHover] = useState<number | null>(null);
  const [lastClicked, setLastClicked] = useState<number | null>(null);
  const [view, setView] = useState<{ key: string; vb: ViewBox } | null>(null);
  const drag = useRef<DragState | null>(null);

  const parsed = useMemo(() => {
    const r = ParcelSchema.safeParse(parcel);
    return r.success ? r.data : null;
  }, [parcel]);

  const geo = useMemo(() => {
    if (!parsed) return null;
    const local = toLocalMetric(parsed.polygonCoordinates, parsed.coordinateSystem);
    const bbox = computeBBox(local);
    const screen = toScreen(local, bbox);
    return {
      local,
      bbox,
      screen,
      labels: edgeLabels(screen, signedAreaOf(local) > 0),
      concave: significantConcaveIndices(local, CONCAVE_MARK_MIN_DEG),
    };
  }, [parsed]);

  const envelopeScreens = useMemo(() => {
    if (!geo || !report) return [];
    const parts =
      report.buildableEnvelopeParts.length > 0
        ? report.buildableEnvelopeParts
        : report.buildableEnvelopePolygon.length >= 3
          ? [report.buildableEnvelopePolygon]
          : [];
    return parts.map((part) => toScreen(part, geo.bbox));
  }, [geo, report]);

  const fit = useMemo<ViewBox>(
    () => (geo ? fitViewBox({ minX: 0, minY: 0, maxX: geo.bbox.maxX - geo.bbox.minX, maxY: geo.bbox.maxY - geo.bbox.minY }, PAD) : { x: 0, y: 0, w: 1, h: 1 }),
    [geo],
  );
  const fitKey = geo
    ? `${resetToken}|${geo.screen.length}|${fit.w.toFixed(4)}|${fit.h.toFixed(4)}`
    : `${resetToken}|none`;
  const vb = view && view.key === fitKey ? view.vb : fit;

  const pxPerUnit = Math.max(1e-9, Math.min(size.w / vb.w, size.h / vb.h));
  const visibleW = size.w / pxPerUnit;
  const u = (px: number): number => px / pxPerUnit;

  // Her render'da güncel değerler (native wheel dinleyicisi için).
  const live = useRef({ vb, fit, fitKey, pxPerUnit });
  live.current = { vb, fit, fitKey, pxPerUnit };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoomAt = useCallback((factor: number, clientX: number | null, clientY: number | null) => {
    const el = containerRef.current;
    if (!el) return;
    const { vb: cur, fit: f0, fitKey: key, pxPerUnit: ppu } = live.current;
    const rect = el.getBoundingClientRect();
    const offX = clientX === null ? 0 : clientX - rect.left - rect.width / 2;
    const offY = clientY === null ? 0 : clientY - rect.top - rect.height / 2;
    const cx = cur.x + cur.w / 2;
    const cy = cur.y + cur.h / 2;
    const px = cx + offX / ppu;
    const py = cy + offY / ppu;
    const newW = clamp(cur.w * factor, f0.w * 0.02, f0.w * 30);
    const f = newW / cur.w;
    const newH = cur.h * f;
    const ncx = px - (f * offX) / ppu;
    const ncy = py - (f * offY) / ppu;
    setView({ key, vb: { x: ncx - newW / 2, y: ncy - newH / 2, w: newW, h: newH } });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, zoomAt]);

  useEffect(() => {
    if (!interactive || selectedEdges.length === 0 || !dispatch) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dispatch({ type: 'selectEdges', edgeIndices: [], mode: 'replace' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [interactive, selectedEdges.length, dispatch]);

  if (!parsed || !geo || geo.screen.length < 3) {
    return (
      <div
        ref={containerRef}
        className="flex h-full w-full items-center justify-center bg-paper font-mono text-[12px] tracking-[0.1em] text-fail"
      >
        PARSEL GEOMETRİSİ GEÇERSİZ
      </div>
    );
  }

  const selectedSet = new Set(selectedEdges);
  const roleOf = new Map(parsed.edges.map((e) => [e.edgeIndex, e]));
  const setbackOf = new Map((report?.edgeSetbacksM ?? []).map((e) => [e.edgeIndex, e.setbackM]));

  const fsPx = clamp(size.w * 0.013, 10, 13);
  const fs = u(fsPx);
  const showConcave = report ? !report.parcelIsConvex : geo.concave.length > 0;
  const envelopeEmpty = report !== null && (report.buildableEnvelopeAreaM2 <= 0 || envelopeScreens.every((part) => part.length < 3));
  const showEnvelope = report !== null && !envelopeEmpty;

  const scaleLen = niceScaleLength(visibleW);
  const scaleWidthPx = scaleLen * pxPerUnit;

  const onBgPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || e.button !== 0) return;
    drag.current = { startX: e.clientX, startY: e.clientY, vb, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onBgPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    setView({ key: fitKey, vb: { ...d.vb, x: d.vb.x - dx / pxPerUnit, y: d.vb.y - dy / pxPerUnit } });
  };
  const onBgPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d && !d.moved && selectedEdges.length > 0) dispatch?.({ type: 'selectEdges', edgeIndices: [], mode: 'replace' });
  };

  const toolbarEdges: ToolbarEdge[] = [];
  for (const i of selectedEdges) {
    const e = roleOf.get(i);
    const l = geo.labels[i];
    if (e && l) toolbarEdges.push({ edgeIndex: i, lengthM: l.lengthM, role: e.role, customSetbackM: e.customSetbackM });
  }
  const chainSeed =
    lastClicked !== null && selectedSet.has(lastClicked) ? lastClicked : (selectedEdges[selectedEdges.length - 1] ?? null);

  let aggregate: { x: number; y: number; angleDeg: number; line1: string; line2: string | null } | null = null;
  if (selectedEdges.length > 3) {
    const sorted = [...new Set(selectedEdges)].sort((a, b) => a - b);
    const midLab = geo.labels[sorted[Math.floor(sorted.length / 2)] as number];
    if (midLab) {
      let total = 0;
      const sbs: number[] = [];
      for (const i of sorted) {
        total += geo.labels[i]?.lengthM ?? 0;
        const sb = setbackOf.get(i);
        if (sb !== undefined) sbs.push(sb);
      }
      const off = u(fsPx * 3.4 + 14);
      let line2: string | null = null;
      if (sbs.length > 0) {
        const first = sbs[0] as number;
        line2 = sbs.every((v) => Math.abs(v - first) < 1e-6) ? `Ç ${first.toFixed(2)} m` : 'Ç karışık';
      }
      aggregate = {
        x: midLab.mid[0] + midLab.outward[0] * off,
        y: midLab.mid[1] + midLab.outward[1] * off,
        angleDeg: midLab.angleDeg,
        line1: `${sorted.length} KENAR · Σ ${total.toFixed(2)} m`,
        line2,
      };
    }
  }

  const btn =
    'h-7 min-w-7 border border-ink bg-paper px-1.5 font-mono text-[11px] text-ink hover:bg-ink hover:text-paper';

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-paper">
      <svg
        width="100%"
        height="100%"
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        className="block select-none"
        style={{ touchAction: 'none', cursor: interactive ? (drag.current?.moved ? 'grabbing' : 'grab') : 'default' }}
        onPointerDown={onBgPointerDown}
        onPointerMove={onBgPointerMove}
        onPointerUp={onBgPointerUp}
        onPointerCancel={onBgPointerUp}
      >
        <defs>
          <pattern
            id={hatchId}
            patternUnits="userSpaceOnUse"
            width={u(9)}
            height={u(9)}
            patternTransform="rotate(45)"
          >
            <line x1={u(4.5)} y1={0} x2={u(4.5)} y2={u(9)} stroke={INK} strokeWidth={u(0.75)} opacity={0.55} />
          </pattern>
        </defs>

        <polygon points={pts(geo.screen)} fill="#FFFFFF" stroke="none" />

        {showEnvelope &&
          envelopeScreens.map((part, k) => (
            <polygon
              key={`env${k}`}
              points={pts(part)}
              fill={`url(#${hatchId})`}
              stroke={INK}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="miter"
            />
          ))}

        {/* Kenar çizgileri */}
        {geo.screen.map((a, i) => {
          const b = geo.screen[(i + 1) % geo.screen.length];
          const lab = geo.labels[i];
          if (!b || !lab) return null;
          const role = roleOf.get(i)?.role ?? 'side_neighbor';
          const common = { x1: a[0], y1: a[1], x2: b[0], y2: b[1], vectorEffect: 'non-scaling-stroke' as const };
          const strip = u(5);
          return (
            <g key={i}>
              {role === 'adjacent_wall' ? (
                <line {...common} stroke={INK} strokeWidth={2.5} strokeDasharray="6 3" />
              ) : (
                <line {...common} stroke={INK} strokeWidth={role === 'front_road' ? 3 : 1.5} strokeLinecap="square" />
              )}
              {role === 'front_road' && (
                <line
                  x1={a[0] + lab.outward[0] * strip}
                  y1={a[1] + lab.outward[1] * strip}
                  x2={b[0] + lab.outward[0] * strip}
                  y2={b[1] + lab.outward[1] * strip}
                  stroke={ROAD}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {interactive && hover === i && !selectedSet.has(i) && (
                <line {...common} stroke={ROAD} strokeWidth={2} />
              )}
              {selectedSet.has(i) && (
                <line {...common} stroke={ROAD} strokeWidth={3} strokeDasharray="7 4" />
              )}
            </g>
          );
        })}

        {/* Konkav köşe işaretleri */}
        {showConcave &&
          geo.concave.map((i) => {
            const p = geo.screen[i];
            if (!p) return null;
            return (
              <circle
                key={`cv${i}`}
                cx={p[0]}
                cy={p[1]}
                r={u(3.5)}
                fill={WARN}
                fillOpacity={0.25}
                opacity={0.7}
                stroke={WARN}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}

        {/* Ölçü etiketleri */}
        {geo.labels.map((lab) => {
          const role = roleOf.get(lab.edgeIndex)?.role ?? 'side_neighbor';
          const lenPx = lab.lengthM * pxPerUnit;
          const forceSelected = selectedSet.has(lab.edgeIndex) && selectedSet.size <= 3;
          if (lenPx < 30 && !forceSelected && hover !== lab.edgeIndex) return null;
          const off = u(fsPx * 1.1 + 8 + (role === 'front_road' ? 5 : 0));
          const ax = lab.mid[0] + lab.outward[0] * off;
          const ay = lab.mid[1] + lab.outward[1] * off;
          const sb = setbackOf.get(lab.edgeIndex);
          const line2 = sb === undefined ? ROLE_ABBR[role] : `Ç ${sb.toFixed(2)} m · ${ROLE_ABBR[role]}`;
          const halo = {
            paintOrder: 'stroke' as const,
            stroke: PAPER,
            strokeWidth: u(3),
            strokeLinejoin: 'round' as const,
          };
          return (
            <g key={`l${lab.edgeIndex}`} transform={`translate(${ax} ${ay}) rotate(${lab.angleDeg})`} pointerEvents="none">
              <text
                y={-fs * 0.3}
                textAnchor="middle"
                className="font-mono"
                fontSize={fs}
                fill={INK}
                style={{ fontVariantNumeric: 'tabular-nums' }}
                {...halo}
              >
                {lab.lengthM.toFixed(2)} m
              </text>
              <text
                y={fs * 0.95}
                textAnchor="middle"
                className="font-mono"
                fontSize={fs * 0.82}
                fill={role === 'front_road' ? ROAD : '#8A8A8A'}
                style={{ fontVariantNumeric: 'tabular-nums' }}
                {...halo}
              >
                {line2}
              </text>
            </g>
          );
        })}

        {/* Zincir seçimi toplu etiketi */}
        {aggregate && (
          <g
            transform={`translate(${aggregate.x} ${aggregate.y}) rotate(${aggregate.angleDeg})`}
            pointerEvents="none"
          >
            <text
              y={-fs * 0.3}
              textAnchor="middle"
              className="font-mono"
              fontSize={fs}
              fontWeight={700}
              fill={ROAD}
              style={{ fontVariantNumeric: 'tabular-nums' }}
              {...LABEL_HALO}
              strokeWidth={u(3)}
            >
              {aggregate.line1}
            </text>
            {aggregate.line2 && (
              <text
                y={fs * 0.95}
                textAnchor="middle"
                className="font-mono"
                fontSize={fs * 0.82}
                fill={ROAD}
                style={{ fontVariantNumeric: 'tabular-nums' }}
                {...LABEL_HALO}
                strokeWidth={u(3)}
              >
                {aggregate.line2}
              </text>
            )}
          </g>
        )}

        {/* Görünmez hit çizgileri */}
        {interactive &&
          dispatch &&
          geo.screen.map((a, i) => {
            const b = geo.screen[(i + 1) % geo.screen.length];
            if (!b) return null;
            return (
              <line
                key={`h${i}`}
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke="transparent"
                strokeWidth={14}
                vectorEffect="non-scaling-stroke"
                pointerEvents="stroke"
                className="cursor-pointer"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover((h) => (h === i ? null : h))}
                onClick={(e) => {
                  setLastClicked(i);
                  dispatch({ type: 'selectEdges', edgeIndices: [i], mode: e.shiftKey ? 'toggle' : 'replace' });
                }}
              />
            );
          })}
      </svg>

      <NorthArrow />
      <ScaleBar lengthM={scaleLen} widthPx={scaleWidthPx} />

      {report && !(interactive && selectedEdges.length > 0) && (
        <div className="pointer-events-none absolute right-3 top-[56px] select-none text-right font-mono text-[10px] tabular-nums text-ink-2">
          ZARF {report.buildableEnvelopeAreaM2.toFixed(2)} m² · PARSEL {report.netParcelAreaM2.toFixed(2)} m²
        </div>
      )}

      {interactive && (
        <div className="absolute bottom-3 right-3 flex gap-1">
          <button type="button" aria-label="Yakınlaştır" className={btn} onClick={() => zoomAt(1 / 1.3, null, null)}>
            +
          </button>
          <button type="button" aria-label="Uzaklaştır" className={btn} onClick={() => zoomAt(1.3, null, null)}>
            −
          </button>
          <button type="button" className={`${btn} tracking-[0.08em]`} onClick={() => setView(null)}>
            SIFIRLA
          </button>
        </div>
      )}

      {interactive && dispatch && toolbarEdges.length > 0 && (
        <EdgeToolbar
          selectedEdges={toolbarEdges}
          dispatch={dispatch}
          wide={size.w >= 560}
          onClose={() => dispatch({ type: 'selectEdges', edgeIndices: [], mode: 'replace' })}
          onChain={() => {
            if (chainSeed === null) return;
            dispatch({
              type: 'selectEdges',
              edgeIndices: chainEdges(geo.local, chainSeed, CHAIN_MAX_TURN_DEG),
              mode: 'replace',
            });
          }}
        />
      )}

      {envelopeEmpty && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-[1.5px] border-fail bg-paper px-4 py-3 text-center font-mono">
          <div className="text-[13px] font-bold uppercase tracking-[0.12em] text-fail">YAPILAŞMA ZARFI OLUŞMADI</div>
          <div className="mt-1 text-[11px] text-ink-2">çekmeler parseli tamamen tüketiyor</div>
        </div>
      )}
    </div>
  );
}
