import type { ReactNode } from 'react';

interface RowProps {
  label: string;
  children: ReactNode;
  /** Etiketin sağında küçük ek içerik (ör. OVERRIDE etiketi). */
  aside?: ReactNode;
}

/** Etiket solda (ikincil, sans), değer sağda sabit genişlikte. */
export default function Row({ label, children, aside }: RowProps) {
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[11.5px] leading-tight text-ink-2">
        <span className="truncate">{label}</span>
        {aside}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  );
}
