import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { EvaluateInput } from '../../engine';
import type { Alternative } from '../../persistence/project-schema';
import { buildComparison, type Tone } from '../../reports/comparison';

interface CompareModalProps {
  active: EvaluateInput;
  alternatives: Alternative[];
  onLoad: (id: string) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

const ACTIVE_ID = '__active';
const TONE: Record<Tone, string> = { better: 'text-pass', worse: 'text-fail', same: 'text-ink-2', none: 'text-ink-2' };
const BTN =
  'cursor-pointer border border-ink bg-paper px-2 py-1 font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-ink hover:bg-ink hover:text-paper';
const STICKY = 'sticky left-0 z-10 bg-paper';

const time = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

export default function CompareModal({ active, alternatives, onLoad, onRemove, onClose }: CompareModalProps) {
  const [baseId, setBaseId] = useState(ACTIVE_ID);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const entries = useMemo(
    () => [
      { id: ACTIVE_ID, label: 'AKTİF TASARIM', input: active },
      ...alternatives.map((a) => ({
        id: a.id,
        label: a.label,
        input: { parcel: a.parcel, zoning: a.zoning, program: a.program },
      })),
    ],
    [active, alternatives],
  );
  // Baz silinmişse aktif tasarıma dön.
  const effectiveBase = entries.some((e) => e.id === baseId) ? baseId : ACTIVE_ID;
  const matrix = useMemo(() => buildComparison(entries, effectiveBase), [entries, effectiveBase]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-paper/90 p-6 print:hidden">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Alternatif fizibilite kıyaslama"
        className="flex max-h-full w-full max-w-[1100px] flex-col border border-ink bg-paper"
      >
        <div className="flex items-center justify-between border-b border-ink px-4 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
            ALTERNATİF FİZİBİLİTE KIYASLAMA
          </span>
          <button type="button" aria-label="Kapat" onClick={onClose} className="cursor-pointer border-0 bg-transparent p-0 text-ink">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="min-h-0 overflow-auto">
          {alternatives.length === 0 && (
            <p className="m-0 border-b border-hair px-4 py-3 text-[12px] text-ink-2">
              Henüz dondurulmuş alternatif yok — üst bardaki DONDUR ile mevcut tasarımı kaydedin.
            </p>
          )}
          <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
            <thead>
              <tr>
                <th className={`${STICKY} min-w-[200px] border-b border-ink px-3 py-2 text-left`} />
                {matrix.columns.map((c, i) => (
                  <th key={c.id} className="min-w-[150px] border-b border-l border-ink px-3 py-2 text-left align-top">
                    <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">{c.label}</div>
                    {i > 0 && <div className="font-mono text-[10px] font-normal text-ink-2">{time(alternatives[i - 1]?.createdAt ?? '')}</div>}
                    <label className="mt-1 flex cursor-pointer items-center gap-1 font-sans text-[10px] font-normal uppercase tracking-[0.08em] text-ink">
                      <input type="radio" name="baz" checked={c.id === effectiveBase} onChange={() => setBaseId(c.id)} />
                      BAZ
                    </label>
                    {c.error && <div className="mt-1 font-mono text-[10px] font-normal text-fail">{c.error}</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((r) => (
                <tr key={r.key}>
                  <th className={`${STICKY} border-b border-hair px-3 py-1.5 text-left font-sans text-[11px] font-normal text-ink`}>
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td key={matrix.columns[i]?.id} className="border-b border-l border-hair px-3 py-1.5 text-right align-top">
                      <div className="text-ink">{c.text}</div>
                      {c.diffText && <div className={TONE[c.tone]}>{c.diffText}</div>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {alternatives.length > 0 && (
              <tfoot>
                <tr>
                  <td className={`${STICKY} px-3 py-2`} />
                  {entries.map((e, i) => (
                    <td key={e.id} className="border-l border-hair px-3 py-2 text-right align-top">
                      {i > 0 &&
                        (confirmId === e.id ? (
                          <div className="flex items-center justify-end gap-1 font-sans text-[10px] uppercase text-ink">
                            Silinsin mi?
                            <button
                              type="button"
                              className={BTN}
                              onClick={() => {
                                setConfirmId(null);
                                onRemove(e.id);
                              }}
                            >
                              EVET
                            </button>
                            <button type="button" className={BTN} onClick={() => setConfirmId(null)}>
                              HAYIR
                            </button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <button type="button" className={BTN} onClick={() => { onLoad(e.id); onClose(); }}>
                              STÜDYOYA YÜKLE
                            </button>
                            <button type="button" className={BTN} onClick={() => setConfirmId(e.id)}>
                              SİL
                            </button>
                          </div>
                        ))}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
