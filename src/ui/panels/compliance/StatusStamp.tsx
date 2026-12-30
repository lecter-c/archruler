import type { ComplianceReport } from '../../../engine';
import { CONCAVE_NOTE, statusCounts } from './format';

interface Props {
  report: ComplianceReport | null;
}

const VERDICT = {
  compliant: { color: 'text-pass border-pass', title: 'MEVZUATA UYGUN' },
  violation: { color: 'text-fail border-fail', title: 'AYKIRILIK TESPİT EDİLDİ' },
  incomplete: { color: 'text-warn border-warn', title: 'EKSİK VERİ — SONUÇ VERİLEMEZ' },
} as const;

/** Teknik mühür: çift çerçeve (dış 2px, 3px boşluk, iç 1px). */
export default function StatusStamp({ report }: Props) {
  if (!report) {
    return (
      <div className="stamp-box border-ink-2 text-ink-2" data-testid="stamp">
        <div className="stamp-inner border-ink-2">
          <div className="text-[20px] font-bold uppercase leading-tight tracking-[0.04em]">HESAPLANAMADI</div>
        </div>
      </div>
    );
  }
  const { fail, warn, total } = statusCounts(report);
  const { color, title } = VERDICT[report.verdict];
  return (
    <div>
      <div className={`stamp-box ${color}`} data-testid="stamp">
        <div className={`stamp-inner ${color}`}>
          <div className="text-[21px] font-bold uppercase leading-tight tracking-[0.04em]">
            {title}
          </div>
          {report.verdict === 'incomplete' && (
            <div className="mt-1.5 text-[11px] font-semibold">Eksik: {report.missingInputs.join(', ')}</div>
          )}
          <div className="mt-1.5 font-mono text-[10px] tabular-nums tracking-[0.08em]">
            FAIL {fail} · UYARI {warn} · KONTROL {total}
          </div>
        </div>
      </div>
      {!report.parcelIsConvex && (
        <div className="mt-2 px-2 py-1 font-mono text-[11px] text-ink-2">
          {CONCAVE_NOTE}
        </div>
      )}
    </div>
  );
}
