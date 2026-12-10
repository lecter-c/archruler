import type { ComplianceReport } from '../../engine';
import StatusStamp from './compliance/StatusStamp';
import MetricBar from './compliance/MetricBar';
import AuditTrail from './compliance/AuditTrail';
import AuxiliarySummary from './compliance/AuxiliarySummary';
import { fmtM2, fmtM2Pair, footprintLimiter, teyitLine } from './compliance/format';

export interface CompliancePanelProps {
  report: ComplianceReport | null;
  error: string | null;
  stale: boolean;
  presetName?: string | null;
}

export default function CompliancePanel({ report, error, stale, presetName }: CompliancePanelProps) {
  const fade = stale ? 'opacity-45' : '';
  return (
    <div className="min-h-full overflow-y-auto border-l border-ink bg-paper">
      <div className="flex items-baseline gap-2 border-b border-ink px-4 py-2.5">
        <span className="font-mono text-[10px] tabular-nums text-ink-2">04</span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">Kontrol</span>
      </div>

      {error !== null && (
        <div className="m-4 border border-fail p-2.5" role="alert" data-testid="input-error">
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-fail">GİRDİ HATASI</div>
          {error.split('\n').map((line, i) => (
            <div key={i} className="mt-1 font-mono text-[11px] text-fail">
              {line}
            </div>
          ))}
        </div>
      )}

      {stale && (
        <div className="border-b border-hair px-4 py-1.5 font-mono text-[10px] tracking-[0.08em] text-ink-2">
          SON GEÇERLİ SONUÇ GÖSTERİLİYOR
        </div>
      )}

      <div className="border-b border-hair p-4">
        <StatusStamp report={report} />
        <p className="mb-0 mt-2 text-[11px] leading-snug text-ink-2">{teyitLine(presetName)}</p>
      </div>

      {report && (
        <div className={fade}>
          <MetricBar
            label="Taban Alanı"
            valueText={fmtM2Pair(report.plannedFootprintM2, report.effectiveMaxFootprintM2)}
            used={report.plannedFootprintM2}
            max={report.effectiveMaxFootprintM2}
            note={`BELİRLEYİCİ: ${footprintLimiter(report)}`}
          />
          <MetricBar
            label="Ana Emsal"
            valueText={fmtM2Pair(report.totalEmsalConsumedM2, report.maxEmsalAreaM2)}
            used={report.totalEmsalConsumedM2}
            max={report.maxEmsalAreaM2}
            note={
              report.remainingEmsalM2 < 0
                ? `AŞIM ${fmtM2(-report.remainingEmsalM2)}`
                : `KALAN ${fmtM2(report.remainingEmsalM2)}`
            }
            noteFail={report.remainingEmsalM2 < 0}
          />
          <MetricBar
            label="%30 Havuz"
            valueText={fmtM2Pair(report.poolTotalM2, report.exemption30CapM2)}
            used={report.poolTotalM2}
            max={report.exemption30CapM2}
            note={
              report.exemption30OverflowToEmsalM2 > 0
                ? `TAŞAN ${fmtM2(report.exemption30OverflowToEmsalM2)} → ANA EMSALE EKLENDİ`
                : 'TAVAN İÇİNDE'
            }
            noteFail={report.exemption30OverflowToEmsalM2 > 0}
          />
          <AuxiliarySummary report={report} variant="panel" />
          <AuditTrail report={report} />
        </div>
      )}
    </div>
  );
}
