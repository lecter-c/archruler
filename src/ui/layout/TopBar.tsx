import { useEffect, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { ChevronDown, Columns3, FolderOpen, Snowflake } from 'lucide-react';
import { SCENARIO_PRESETS } from '../../engine';
import { MAX_ALTERNATIVES, type StudioAction } from '../state/studio-reducer';
import type { SaveStatus } from '../state/use-autosave';

export interface MenuEntry {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
}

interface TopBarProps {
  presetId: string | null;
  dispatch: Dispatch<StudioAction>;
  projectName: string;
  onRename: (name: string) => void;
  onProjects: () => void;
  saveStatus: SaveStatus;
  savedAt: string | null;
  saveError: string;
  importItems: MenuEntry[];
  exportItems: MenuEntry[];
  alternativeCount: number;
  suggestedLabel: string;
  onFreeze: (label: string) => void;
  onCompare: () => void;
}

const BTN =
  'inline-flex h-7 shrink-0 cursor-pointer whitespace-nowrap items-center gap-1.5 border border-ink px-3 font-sans text-[11px] font-medium uppercase tracking-[0.08em] bg-paper text-ink hover:bg-ink hover:text-paper';

/** Kare, 1px mürekkep açılır menü; Esc/dış tık kapatır, ok tuşlarıyla gezilir. */
function Menu({ label, items }: { label: string; items: MenuEntry[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const els = [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];
      const i = els.indexOf(document.activeElement as HTMLElement);
      els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
    }
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button
        ref={btn}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={BTN}
      >
        {label}
        <ChevronDown size={12} strokeWidth={1.5} />
      </button>
      {open && (
        <div role="menu" aria-label={label} className="absolute right-0 top-full z-40 mt-px min-w-[260px] border border-ink bg-paper">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
              className="block w-full cursor-pointer border-0 border-b border-hair bg-paper px-3 py-2 text-left font-sans text-[11px] uppercase tracking-[0.08em] text-ink last:border-b-0 hover:bg-ink hover:text-paper focus:bg-ink focus:text-paper focus:outline-none disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-paper disabled:hover:text-ink"
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** DONDUR: etiket sorulan küçük inline popover. */
function FreezeButton({ count, suggested, onFreeze }: { count: number; suggested: string; onFreeze: (l: string) => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const full = count >= MAX_ALTERNATIVES;
  const confirm = () => {
    const v = label.trim();
    if (v === '') return;
    setOpen(false);
    onFreeze(v);
  };
  return (
    <div className="relative">
      <button
        type="button"
        disabled={full}
        title={full ? 'En fazla 4 alternatif' : 'Alternatif Olarak Dondur (Snapshot)'}
        onClick={() => {
          setLabel(suggested);
          setOpen((o) => !o);
        }}
        className={`${BTN} disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-paper disabled:hover:text-ink`}
      >
        <Snowflake size={14} strokeWidth={1.5} />
        <span className="hidden xl:inline">DONDUR</span>
      </button>
      {open && !full && (
        <div className="absolute left-0 top-full z-40 mt-px flex gap-1 border border-ink bg-paper p-2">
          <input
            autoFocus
            aria-label="Alternatif etiketi"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') confirm();
              else if (e.key === 'Escape') setOpen(false);
            }}
            className="h-7 w-[180px] border border-ink bg-white px-1.5 font-mono text-[12px] text-ink outline-none"
          />
          <button type="button" onClick={confirm} className={BTN}>
            DONDUR
          </button>
        </div>
      )}
    </div>
  );
}

function ProjectName({ name, onRename }: { name: string; onRename: (n: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const commit = () => {
    setEditing(false);
    const v = draft.trim();
    if (v !== '' && v !== name) onRename(v);
  };
  if (!editing) {
    return (
      <button
        type="button"
        title="Proje adını düzenle"
        onClick={() => {
          setDraft(name);
          setEditing(true);
        }}
        className="max-w-[220px] cursor-text truncate border border-transparent bg-transparent px-1.5 py-1 font-mono text-[12px] text-ink hover:border-hair"
      >
        {name}
      </button>
    );
  }
  return (
    <input
      autoFocus
      aria-label="Proje adı"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') setEditing(false);
      }}
      className="w-[200px] border border-ink bg-white px-1.5 py-1 font-mono text-[12px] text-ink outline-none"
    />
  );
}

function SaveIndicator({ status, savedAt, error }: { status: SaveStatus; savedAt: string | null; error: string }): ReactNode {
  const time = savedAt
    ? new Date(savedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    : '';
  const cls = 'whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.08em] tabular-nums';
  if (status === 'error')
    return (
      <span role="status" title={error} className={`${cls} text-fail`}>
        KAYIT HATASI
      </span>
    );
  return (
    <span role="status" className={`${cls} text-ink-2`}>
      {status === 'saving' ? 'KAYDEDİLİYOR…' : `KAYDEDİLDİ ${time}`.trim()}
    </span>
  );
}

export default function TopBar({
  presetId,
  dispatch,
  projectName,
  onRename,
  onProjects,
  saveStatus,
  savedAt,
  saveError,
  importItems,
  exportItems,
  alternativeCount,
  suggestedLabel,
  onFreeze,
  onCompare,
}: TopBarProps) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-3 border-b border-ink bg-paper px-4 xl:gap-4">
      <span className="whitespace-nowrap font-mono text-[13px] font-bold tracking-[0.06em] text-ink">ARCHRULER</span>
      <button type="button" onClick={onProjects} className={BTN}>
        <FolderOpen size={14} strokeWidth={1.5} />
        PROJELERİM
      </button>
      <ProjectName name={projectName} onRename={onRename} />
      <SaveIndicator status={saveStatus} savedAt={savedAt} error={saveError} />

      <label className="relative flex items-center">
        <span className="sr-only">Senaryo</span>
        <select
          value={presetId ?? ''}
          onChange={(e) => {
            if (e.target.value) dispatch({ type: 'loadPreset', id: e.target.value });
          }}
          className="h-7 min-w-[150px] cursor-pointer appearance-none border border-ink bg-white py-0 pl-2 pr-7 font-sans text-[12px] text-ink outline-none focus:border-b-2 xl:min-w-[210px]"
        >
          <option value="" disabled>
            — Özel —
          </option>
          {SCENARIO_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} strokeWidth={1.5} className="pointer-events-none absolute right-2 text-ink" />
      </label>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <FreezeButton count={alternativeCount} suggested={suggestedLabel} onFreeze={onFreeze} />
        <button type="button" onClick={onCompare} title="Alternatifleri kıyasla" className={BTN}>
          <Columns3 size={14} strokeWidth={1.5} />
          <span className="hidden xl:inline">KIYASLA</span> ({alternativeCount})
        </button>
        <Menu label="İÇE AKTAR" items={importItems} />
        <Menu label="DIŞA AKTAR" items={exportItems} />
      </div>
    </header>
  );
}
