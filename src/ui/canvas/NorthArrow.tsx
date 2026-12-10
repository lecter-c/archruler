/** İnce ok + K harfi (Kuzey). */
export default function NorthArrow() {
  return (
    <div className="pointer-events-none absolute right-3 top-3 select-none text-ink">
      <svg width={24} height={44} viewBox="0 0 24 44" className="block">
        <text x={12} y={11} textAnchor="middle" fontFamily="ui-monospace, Consolas, monospace" fontSize={11} fill="#111111">
          K
        </text>
        <line x1={12} y1={43} x2={12} y2={15} stroke="#111111" strokeWidth={1} />
        <polygon points="12,14 8,24 12,21 16,24" fill="#111111" />
      </svg>
    </div>
  );
}
