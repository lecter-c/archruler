import type { ComplianceReport } from '../../../engine';
import { fmtM2 } from './format';

interface Props {
  report: ComplianceReport;
  variant: 'panel' | 'print';
}

const nfInt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

type Tone = 'pass' | 'warn' | 'fail';

const TONE_TEXT: Record<Tone, string> = { pass: 'text-pass', warn: 'text-warn', fail: 'text-fail' };
const TONE_LABEL: Record<Tone, string> = { pass: 'PASS', warn: 'WARN', fail: 'FAIL' };

function Badge({ tone }: { tone: Tone }) {
  return (
    <span
      className={`inline-block border border-current px-1 font-mono text-[10px] tabular-nums tracking-[0.08em] ${TONE_TEXT[tone]}`}
    >
      {TONE_LABEL[tone]}
    </span>
  );
}

interface Row {
  key: string;
  label: string;
  required: string;
  provided: string;
  tone: Tone;
}

function exemptReason(shelter: ComplianceReport['shelter']): string {
  return shelter.basis === 'residential_units'
    ? `${shelter.unitCount} bağımsız bölüm < ${nfInt.format(shelter.threshold)}`
    : `emsal ${fmtM2(shelter.emsalM2)} < ${nfInt.format(shelter.threshold)} m²`;
}

function rowsOf(report: ComplianceReport): Row[] {
  const { parking, shelter } = report;
  const shelterRequired = shelter.required
    ? `${shelter.persons} KİŞİ · GEREKLİ ${fmtM2(shelter.requiredAreaM2)}`
    : `MUAF (${exemptReason(shelter)})`;
  return [
    {
      key: 'parking',
      label: 'OTOPARK',
      required: `GEREKLİ ${parking.requiredCars} ARAÇ · ${fmtM2(parking.requiredAreaM2)}`,
      provided: `SAĞLANAN ${fmtM2(parking.providedAreaM2)}`,
      tone: parking.status === 'pass' ? 'pass' : 'warn',
    },
    {
      key: 'shelter',
      label: 'SIĞINAK',
      required: shelterRequired,
      provided: shelter.required ? `SAĞLANAN ${fmtM2(shelter.providedAreaM2)}` : '',
      tone: shelter.status === 'pass' ? 'pass' : 'fail',
    },
  ];
}

export default function AuxiliarySummary({ report, variant }: Props) {
  const rows = rowsOf(report);

  if (variant === 'print') {
    return (
      <section data-testid="auxiliary-summary" className="text-[9pt] text-ink">
        <h3 className="mb-1 border-b border-ink pb-0.5 text-[9pt] font-semibold uppercase tracking-[0.14em]">
          OTOPARK &amp; SIĞINAK
        </h3>
        <table className="w-full border-collapse font-mono tabular-nums">
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-hair">
                <th scope="row" className="py-0.5 pr-2 text-left font-semibold uppercase tracking-[0.06em]">
                  {r.label}
                </th>
                <td className="py-0.5 pr-2 uppercase">{r.required}</td>
                <td className="py-0.5 pr-2 uppercase">{r.provided}</td>
                <td className={`py-0.5 text-right ${TONE_TEXT[r.tone]}`}>{TONE_LABEL[r.tone]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  return (
    <section className="border-b border-hair px-4 py-3" data-testid="auxiliary-summary">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">OTOPARK &amp; SIĞINAK</h3>
      <div className="mt-1.5">
        {rows.map((r) => (
          <div key={r.key} className="flex items-start justify-between gap-2 border-t border-hair py-1.5 first:border-t-0">
            <div className="min-w-0 font-mono text-[10px] uppercase tabular-nums tracking-[0.04em]">
              <div className="font-semibold tracking-[0.1em] text-ink">{r.label}</div>
              <div className="text-ink">{r.required}</div>
              {r.provided && <div className="text-ink-2">{r.provided}</div>}
            </div>
            <Badge tone={r.tone} />
          </div>
        ))}
      </div>
    </section>
  );
}
