import type { ReactNode } from 'react';
import type { ComplianceReport } from '../../engine';
import type { StudioState } from '../state/studio-reducer';
import ParcelCanvas from '../canvas/ParcelCanvas';
import StatusStamp from '../panels/compliance/StatusStamp';
import { fmtAuditResult, fmtM, fmtM2, shortClause, statusLabel } from '../panels/compliance/format';

export interface PrintReportProps {
  state: StudioState;
  report: ComplianceReport | null;
}

const ORDER_LABEL: Record<string, string> = {
  ayrik: 'Ayrık',
  bitisik: 'Bitişik',
  blok: 'Blok',
  ikiz: 'İkiz',
};

const nf2 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

function Heading({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 mt-4 text-[9pt] font-semibold uppercase tracking-[0.14em]">{children}</div>
  );
}

export default function PrintReport({ state, report }: PrintReportProps) {
  const { parcel, zoning } = state;
  const date = new Date().toLocaleDateString('tr-TR');

  const left: [string, string][] = [
    ['İl', parcel.il],
    ['İlçe', parcel.ilce],
    ['Mahalle', parcel.mahalle],
    ['Ada', parcel.ada],
    ['Parsel', parcel.parsel],
  ];
  const right: [string, string][] = [
    ['Nizam', ORDER_LABEL[zoning.buildingOrder] ?? zoning.buildingOrder],
    ['TAKS', zoning.taks === null ? 'tanımsız' : nf2.format(zoning.taks)],
    ['KAKS', nf2.format(zoning.kaks)],
    ['Maks. kat', String(zoning.maxFloors)],
    ['Yençok', zoning.yencokM === null || zoning.yencokM === undefined ? 'tanımsız' : fmtM(zoning.yencokM)],
    ['Kullanım', zoning.usage],
  ];
  const rows = Math.max(left.length, right.length);

  const summary: [string, string][] = report
    ? [
        ['Net parsel alanı', fmtM2(report.netParcelAreaM2)],
        ['Uygulanan çekme — ön', fmtM(report.appliedSetbacksM.front)],
        ['Uygulanan çekme — yan', fmtM(report.appliedSetbacksM.side)],
        ['Uygulanan çekme — arka', fmtM(report.appliedSetbacksM.rear)],
        ['Yapılaşma zarfı alanı', fmtM2(report.buildableEnvelopeAreaM2)],
        ['Maks. TAKS alanı', report.maxTaksAreaM2 === null ? 'tanımsız' : fmtM2(report.maxTaksAreaM2)],
        ['Planlanan taban alanı', fmtM2(report.plannedFootprintM2)],
        ['Etkin azami taban alanı', fmtM2(report.effectiveMaxFootprintM2)],
        ['Maks. emsal alanı', fmtM2(report.maxEmsalAreaM2)],
        ['Kullanılan emsal', fmtM2(report.totalEmsalConsumedM2)],
        ['Kalan emsal', fmtM2(report.remainingEmsalM2)],
        ['%30 tavanı', fmtM2(report.exemption30CapM2)],
        ['%30 kullanılan (havuz)', fmtM2(report.poolTotalM2)],
        ['%30 taşan (ana emsale)', fmtM2(report.exemption30OverflowToEmsalM2)],
        ['%30 dışı toplam', fmtM2(report.nonPoolExemptTotalM2)],
      ]
    : [];

  return (
    <div className="print-sheet font-sans text-black">
      <div className="flex items-baseline justify-between border border-black px-3 py-2">
        <span className="text-[11pt] font-bold tracking-[0.1em]">ARCHRULER // PAİY ÖN KONTROL FÖYÜ</span>
        <span className="text-right font-mono text-[9pt] tabular-nums">
          {date}
          {report && <> · {report.paiyVersion}</>}
        </span>
      </div>

      <Heading>Künye</Heading>
      <table>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i}>
              <th style={{ width: '16%' }}>{left[i]?.[0] ?? ''}</th>
              <td style={{ width: '34%' }}>{left[i]?.[1] ?? ''}</td>
              <th style={{ width: '16%' }}>{right[i]?.[0] ?? ''}</th>
              <td style={{ width: '34%' }}>{right[i]?.[1] ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="avoid-break mt-4">
        <StatusStamp report={report} />
      </div>

      <Heading>Pafta — Parsel ve Yapılaşma Zarfı</Heading>
      <div className="pafta">
        <ParcelCanvas parcel={parcel} report={report} selectedEdge={null} interactive={false} />
      </div>

      {report && (
        <>
          <Heading>Özet Metraj</Heading>
          <table className="avoid-break">
            <tbody>
              {summary.map(([k, v]) => (
                <tr key={k}>
                  <th style={{ width: '60%' }}>{k}</th>
                  <td className="num">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <Heading>Denetim İzi</Heading>
          <table>
            <thead>
              <tr>
                <th>Madde</th>
                <th>Açıklama</th>
                <th>Formül</th>
                <th>Sonuç</th>
                <th>Durum</th>
                <th>Override</th>
              </tr>
            </thead>
            <tbody>
              {report.auditTrail.map((s, i) => (
                <tr key={`${s.ruleId}-${i}`}>
                  <td className="font-mono text-[8pt]">{shortClause(s.clause)}</td>
                  <td>{s.description}</td>
                  <td className="font-mono text-[8pt]">{s.formula}</td>
                  <td className="num">{fmtAuditResult(s)}</td>
                  <td
                    className="font-mono text-[8pt] font-bold"
                    style={{ color: s.status === 'pass' ? '#1B5E20' : s.status === 'warning' ? '#B26A00' : '#C62828' }}
                  >
                    {statusLabel(s.status)}
                  </td>
                  <td className="font-mono text-[8pt]">{s.overrideApplied ? 'OVERRIDE' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <p className="mt-4 border-t border-black pt-2 text-[8.5pt]">
        Ofis içi ön kontrol çıktısıdır; resmî imar durumu ve ruhsat incelemesi yerine geçmez.
      </p>
    </div>
  );
}
