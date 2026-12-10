import { X } from 'lucide-react';
import type { StudioState } from '../state/studio-reducer';

interface ImportNoticeProps {
  notice: StudioState['importNotice'];
  onClose: () => void;
}

export default function ImportNotice({ notice, onClose }: ImportNoticeProps) {
  if (!notice) return <div />;
  const isError = notice.kind === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start gap-3 border-b px-4 py-1.5 text-[12px] ${
        isError ? 'border-l-[3px] border-b-hair border-l-fail text-fail' : 'border-b-hair text-ink'
      }`}
    >
      <span className="min-w-0 flex-1 leading-snug">{notice.text}</span>
      <button
        type="button"
        aria-label="Bildirimi kapat"
        onClick={onClose}
        className="shrink-0 cursor-pointer border-0 bg-transparent p-0.5 text-inherit hover:opacity-60"
      >
        <X size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}
