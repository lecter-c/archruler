import { useEffect, useRef, useState } from 'react';

interface NumberFieldProps {
  value: number | null | undefined;
  /** Boş metin → bu değer iletilir. */
  emptyValue: null | undefined;
  onChange: (value: number | null | undefined) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  placeholder?: string;
  className?: string;
  width?: string;
}

function toText(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? '' : String(v).replace('.', ',');
}

function parse(text: string): number | 'empty' | 'invalid' {
  const t = text.trim().replace(',', '.');
  if (t === '') return 'empty';
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return 'invalid';
  const n = Number(t);
  return Number.isFinite(n) ? n : 'invalid';
}

/** Mono, sağa hizalı sayı girişi; ara metin yerel tutulur, yalnızca geçerli sayıda dispatch edilir. */
export default function NumberField({
  value,
  emptyValue,
  onChange,
  unit,
  min,
  max,
  label,
  placeholder,
  className = '',
  width = 'w-full',
}: NumberFieldProps) {
  const [text, setText] = useState(toText(value));
  const lastEmitted = useRef<number | null | undefined>(value);

  useEffect(() => {
    // Dışarıdan gelen değer bizim son gönderdiğimizden farklıysa metni eşitle.
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setText(toText(value));
    }
  }, [value]);

  const handle = (raw: string) => {
    setText(raw);
    const p = parse(raw);
    if (p === 'invalid') return;
    let out: number | null | undefined;
    if (p === 'empty') out = emptyValue;
    else {
      if ((min !== undefined && p < min) || (max !== undefined && p > max)) return;
      out = p;
    }
    lastEmitted.current = out;
    onChange(out);
  };

  return (
    <label
      className={`group flex min-w-0 items-center border border-hair border-b-ink-2 bg-white focus-within:border-b-2 focus-within:border-ink ${width} ${className}`}
    >
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => handle(e.target.value)}
        onBlur={() => setText(toText(lastEmitted.current))}
        className="min-w-0 flex-1 border-0 bg-transparent px-1.5 py-1 text-right font-mono text-[12px] tabular-nums text-ink outline-none placeholder:text-hair"
      />
      {unit && <span className="pr-1.5 font-mono text-[10px] text-ink-2">{unit}</span>}
    </label>
  );
}
