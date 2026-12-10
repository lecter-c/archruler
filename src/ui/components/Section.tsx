import { useState, type ReactNode } from 'react';

interface SectionProps {
  code: string;
  title: string;
  children: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  badge?: ReactNode;
}

/** Pafta antedi tarzı bölüm: mono kod + büyük harf başlık, altında 1px çizgi. */
export default function Section({ code, title, children, collapsible = false, defaultOpen = true, badge }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const header = (
    <>
      <span className="font-mono text-[10px] tabular-nums text-ink-2">{code}</span>
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{title}</span>
      {badge}
      {collapsible &&<span className="ml-auto font-mono text-[11px] text-ink">{open ? '−' : '+'}</span>}
    </>
  );
  return (
    <section className="border-b border-ink">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full cursor-pointer items-baseline gap-2 border-0 bg-transparent px-4 py-2.5 text-left"
        >
          {header}
        </button>
      ) : (
        <div className="flex items-baseline gap-2 px-4 py-2.5">{header}</div>
      )}
      {open && <div className="border-t border-hair px-4 pb-3 pt-2">{children}</div>}
    </section>
  );
}
