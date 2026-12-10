interface Props {
  label: string;
  /** Sağ başlıkta gösterilen "planlanan / maks." metni. */
  valueText: string;
  used: number;
  max: number;
  note: string;
  noteFail?: boolean;
}

/** Aşan kısım için maksimum ek gösterim oranı. */
const OVER_DISPLAY_CAP = 0.5;

export default function MetricBar({ label, valueText, used, max, note, noteFail = false }: Props) {
  const ratio = max > 0 ? used / max : used > 0 ? 1 + OVER_DISPLAY_CAP : 0;
  const over = ratio > 1;
  // Bar toplam genişliği = 1 + (aşım varsa) gösterim payı; dolgu oransal.
  const total = over ? 1 + OVER_DISPLAY_CAP : 1;
  const inkPct = (Math.min(ratio, 1) / total) * 100;
  const overPct = over ? ((Math.min(ratio, 1 + OVER_DISPLAY_CAP) - 1) / total) * 100 : 0;
  return (
    <div className="border-b border-hair px-4 py-3" data-testid="metric">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-ink">{valueText}</span>
      </div>
      <div className="mt-1.5 flex h-2 border border-ink">
        <div className="h-full bg-ink" style={{ width: `${inkPct}%` }} />
        {over && <div className="h-full bg-fail" style={{ width: `${overPct}%` }} />}
      </div>
      <div
        className={`mt-1 font-mono text-[10px] uppercase tabular-nums tracking-[0.06em] ${noteFail ? 'text-fail' : 'text-ink-2'}`}
      >
        {note}
      </div>
    </div>
  );
}
