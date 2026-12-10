interface TextFieldProps {
  value: string;
  onChange: (v: string) => void;
  label: string;
  width?: string;
  align?: 'left' | 'right';
  className?: string;
}

export default function TextField({ value, onChange, label, width = 'w-[150px]', align = 'right', className = '' }: TextFieldProps) {
  return (
    <input
      type="text"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${width} border border-hair border-b-ink-2 bg-white px-1.5 py-1 font-mono text-[12px] text-ink outline-none focus:border-ink focus:border-b-2 ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${className}`}
    />
  );
}
