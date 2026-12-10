import { useEffect, useRef, useState, type Dispatch } from 'react';
import { X } from 'lucide-react';
import type { ZoningRulesInput } from '../../engine';
import {
  ImarParseError,
  buildManualPrompt,
  buildZoningPatch,
  parseImarJson,
  type ImarExtraction,
} from '../../ingestion/imar-extractor';
import type { StudioAction } from '../state/studio-reducer';
import {
  clearSessionKey,
  extractImarWithClaude,
  loadSessionKey,
  saveSessionKey,
} from '../services/anthropic-imar';
import ImarConfirmTable, { defaultAccepted } from './ImarConfirmTable';

interface Props {
  zoning: ZoningRulesInput;
  dispatch: Dispatch<StudioAction>;
  onClose: () => void;
}

type Mode = 'A' | 'B';

const BTN =
  'inline-flex h-7 cursor-pointer items-center gap-1.5 border border-ink px-3 font-sans text-[11px] font-medium uppercase tracking-[0.08em] disabled:cursor-not-allowed disabled:opacity-40';
const BTN_LIGHT = `${BTN} bg-paper text-ink hover:bg-ink hover:text-paper`;
const BTN_DARK = `${BTN} bg-ink text-paper hover:bg-paper hover:text-ink`;
const LABEL = 'mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink';

function ErrorBox({ text }: { text: string }) {
  return (
    <div role="alert" className="border border-fail bg-fail/5 px-3 py-2 text-[12px] text-fail">
      {text}
    </div>
  );
}

export default function ImarReaderModal({ zoning, dispatch, onClose }: Props) {
  const [mode, setMode] = useState<Mode>('A');
  const [apiKey, setApiKey] = useState<string>(() => loadSessionKey());
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [extraction, setExtraction] = useState<ImarExtraction | null>(null);
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      mounted.current = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const setResult = (ex: ImarExtraction) => {
    setExtraction(ex);
    setAccepted(defaultAccepted(ex));
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
  };

  const runClaude = async () => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      saveSessionKey(apiKey.trim());
      const ex = await extractImarWithClaude(file, apiKey);
      if (mounted.current) setResult(ex);
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : 'Belge okunamadı.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildManualPrompt());
      setCopied(true);
      setError(null);
      window.setTimeout(() => {
        if (mounted.current) setCopied(false);
      }, 2000);
    } catch {
      setError('Panoya kopyalanamadı; tarayıcı iznini kontrol edin.');
    }
  };

  const validate = () => {
    setError(null);
    try {
      setResult(parseImarJson(jsonText));
    } catch (err) {
      setError(err instanceof ImarParseError || err instanceof Error ? err.message : 'JSON doğrulanamadı.');
    }
  };

  const toggle = (key: string) =>
    setAccepted((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const patch = extraction ? buildZoningPatch(extraction, accepted) : null;
  const count = patch
    ? Object.keys(patch.zoning).length + Object.keys(patch.specifiedSetbacks).length + Object.keys(patch.overrides).length
    : 0;

  const apply = () => {
    if (!patch || count === 0) return;
    dispatch({
      type: 'applyImarPatch',
      patch,
      note: `İmar durumu belgesinden ${count} alan stüdyoya aktarıldı (imar_pdf_ocr)`,
    });
    onClose();
  };

  const segBtn = (m: Mode, text: string) => (
    <button
      type="button"
      onClick={() => switchMode(m)}
      aria-pressed={mode === m}
      className={`h-8 cursor-pointer border border-ink px-4 text-[11px] font-semibold uppercase tracking-[0.1em] ${
        mode === m ? 'bg-ink text-paper' : 'bg-paper text-ink hover:bg-hair/50'
      } ${m === 'B' ? '-ml-px' : ''}`}
    >
      {text}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-paper/90 print:hidden">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="İmar durumu belge okuyucu"
        className="flex max-h-[90vh] w-full max-w-[880px] flex-col border border-ink bg-paper"
      >
        <header className="flex items-center border-b border-ink px-4 py-2.5">
          <h2 className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em]">İMAR DURUMU BELGE OKUYUCU</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="ml-auto inline-flex h-6 w-6 cursor-pointer items-center justify-center border border-ink bg-paper text-ink hover:bg-ink hover:text-paper"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
          <div className="flex">
            {segBtn('A', 'A — CLAUDE VISION (API)')}
            {segBtn('B', 'B — ANAHTARSIZ (KOPYALA-YAPIŞTIR)')}
          </div>

          {mode === 'A' ? (
            <div className="flex flex-col gap-3">
              <div>
                <label className={LABEL} htmlFor="imar-key">
                  ANTHROPIC API ANAHTARI
                </label>
                <div className="flex gap-2">
                  <input
                    id="imar-key"
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    disabled={busy}
                    className="h-7 flex-1 border border-ink bg-white px-2 font-mono text-[12px] outline-none focus:border-b-2"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      clearSessionKey();
                      setApiKey('');
                    }}
                    className={BTN_LIGHT}
                  >
                    ANAHTARI UNUT
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-ink-2">Yalnızca bu sekmede, sessionStorage&apos;da tutulur.</p>
              </div>
              <div>
                <label className={LABEL} htmlFor="imar-file">
                  BELGE (PDF / PNG / JPG / WEBP)
                </label>
                <input
                  id="imar-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  disabled={busy}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="text-[12px]"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={busy || !file || apiKey.trim() === ''}
                  onClick={() => void runClaude()}
                  className={BTN_DARK}
                >
                  OKU
                </button>
                {busy && <span className="font-mono text-[12px] tracking-[0.08em]">OKUNUYOR…</span>}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => void copyPrompt()} className={BTN_LIGHT}>
                  PROMPTU KOPYALA
                </button>
                {copied && <span className="font-mono text-[11px] text-pass">kopyalandı</span>}
              </div>
              <p className="text-[11px] text-ink-2">
                Promptu belgeyle birlikte kendi yapay zeka asistanınıza verin, dönen JSON&apos;u aşağıya yapıştırın.
              </p>
              <div>
                <label className={LABEL} htmlFor="imar-json">
                  YAPAY ZEKA ÇIKTISI (JSON)
                </label>
                <textarea
                  id="imar-json"
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  rows={8}
                  spellCheck={false}
                  className="w-full resize-y border border-ink bg-white p-2 font-mono text-[12px] outline-none focus:border-b-2"
                />
              </div>
              <div>
                <button type="button" disabled={jsonText.trim() === ''} onClick={validate} className={BTN_DARK}>
                  DOĞRULA
                </button>
              </div>
            </div>
          )}

          {error && <ErrorBox text={error} />}

          {extraction && (
            <ImarConfirmTable extraction={extraction} zoning={zoning} accepted={accepted} onToggle={toggle} />
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-ink px-4 py-2.5">
          <button type="button" onClick={onClose} className={BTN_LIGHT}>
            İPTAL
          </button>
          <button type="button" disabled={!extraction || count === 0} onClick={apply} className={BTN_DARK}>
            STÜDYOYA AKTAR ({count} alan)
          </button>
        </footer>
      </div>
    </div>
  );
}
