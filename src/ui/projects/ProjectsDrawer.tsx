import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ProjectSummary } from '../../persistence/project-storage';

interface Props {
  open: boolean;
  onClose: () => void;
  projects: ProjectSummary[];
  activeId: string;
  notes: string;
  onNotes: (v: string) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onSaveAs: (name: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
}

const BTN =
  'h-7 cursor-pointer border border-ink bg-paper px-2.5 font-sans text-[11px] font-medium uppercase tracking-[0.08em] text-ink hover:bg-ink hover:text-paper';

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function ProjectsDrawer({
  open,
  onClose,
  projects,
  activeId,
  notes,
  onNotes,
  onOpen,
  onNew,
  onSaveAs,
  onDuplicate,
  onRemove,
}: Props) {
  const [saveAsName, setSaveAsName] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const active = projects.find((p) => p.id === activeId);

  return (
    <div className="fixed inset-0 z-40 print:hidden">
      <div className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <aside
        role="dialog"
        aria-label="Projelerim"
        className="absolute inset-y-0 left-0 flex w-[360px] flex-col border-r border-ink bg-paper"
      >
        <div className="flex items-center border-b border-ink px-4 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">PROJELERİM</span>
          <button type="button" aria-label="Kapat" onClick={onClose} className="ml-auto cursor-pointer border-0 bg-transparent p-0.5 text-ink hover:opacity-60">
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-hair px-4 py-2.5">
          <button type="button" className={BTN} onClick={() => { onNew(); onClose(); }}>
            YENİ PROJE
          </button>
          <button type="button" className={BTN} onClick={() => setSaveAsName(active?.name ?? '')}>
            FARKLI KAYDET
          </button>
          <button type="button" className={BTN} disabled={!active} onClick={() => onDuplicate(activeId)}>
            KOPYALA
          </button>
        </div>

        {saveAsName !== null && (
          <form
            className="flex gap-2 border-b border-hair px-4 py-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              const n = saveAsName.trim();
              if (n) {
                onSaveAs(n);
                setSaveAsName(null);
              }
            }}
          >
            <input
              autoFocus
              aria-label="Yeni proje adı"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              className="min-w-0 flex-1 border border-ink bg-white px-1.5 py-1 font-mono text-[12px] text-ink outline-none"
            />
            <button type="submit" className={BTN}>KAYDET</button>
            <button type="button" className={BTN} onClick={() => setSaveAsName(null)}>VAZGEÇ</button>
          </form>
        )}

        <ul className="m-0 min-h-0 flex-1 list-none overflow-y-auto p-0">
          {projects.map((p) => (
            <li key={p.id} className="border-b border-hair">
              <div className="flex items-center gap-2 px-4 py-2">
                <button
                  type="button"
                  onClick={() => { onOpen(p.id); onClose(); }}
                  className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 border-0 bg-transparent p-0 text-left"
                >
                  <span className="w-2 shrink-0 font-mono text-[11px] text-ink">{p.id === activeId ? '■' : ''}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink">{p.name}</span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-ink-2">{fmt(p.updatedAt)}</span>
                </button>
                <button type="button" className={BTN} onClick={() => setConfirmId(p.id)}>
                  SİL
                </button>
              </div>
              {confirmId === p.id && (
                <div role="alert" className="flex items-center gap-2 border-t border-hair px-4 py-2 text-[11px] text-fail">
                  <span className="flex-1">Bu proje kalıcı olarak silinecek</span>
                  <button type="button" className={BTN} onClick={() => { onRemove(p.id); setConfirmId(null); }}>
                    SİL
                  </button>
                  <button type="button" className={BTN} onClick={() => setConfirmId(null)}>
                    VAZGEÇ
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        <div className="border-t border-ink px-4 py-2.5">
          <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            Notlar
            <textarea
              value={notes}
              onChange={(e) => onNotes(e.target.value)}
              rows={4}
              className="mt-1 block w-full resize-y border border-hair border-b-ink-2 bg-white px-1.5 py-1 font-mono text-[12px] normal-case tracking-normal text-ink outline-none focus:border-ink"
            />
          </label>
        </div>
      </aside>
    </div>
  );
}
