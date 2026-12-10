interface ScaleBarProps {
  /** Çubuğun gerçek uzunluğu (m). */
  lengthM: number;
  /** Ekran uzunluğu (px). */
  widthPx: number;
}

function fmtLen(n: number): string {
  return Number.isInteger(n) ? String(n) : String(n).replace(/0+$/, '');
}

/** Siyah-beyaz bölümlü teknik ölçek çubuğu (4 segment). */
export default function ScaleBar({ lengthM, widthPx }: ScaleBarProps) {
  const seg = widthPx / 4;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 select-none font-mono text-[10px] tabular-nums text-ink">
      <svg width={widthPx + 2} height={8} className="block overflow-visible">
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={1 + i * seg}
            y={0.5}
            width={seg}
            height={6}
            fill={i % 2 === 0 ? '#111111' : '#FAFAFA'}
            stroke="#111111"
            strokeWidth={1}
          />
        ))}
      </svg>
      <div className="relative mt-0.5 h-3" style={{ width: widthPx + 2 }}>
        <span className="absolute left-0">0</span>
        <span className="absolute right-0 translate-x-1/2 whitespace-nowrap">{fmtLen(lengthM)} m</span>
      </div>
    </div>
  );
}
