// The "Pointer Stack" logo: four arrows for the 4-Pointer Promise
export function DnpMark({ className, dark }: { className?: string; dark?: boolean }) {
  const [a, b, c, d] = dark ? ["#FF7A1A", "#FF2D87", "#8B5CF6", "#14C9C9"] : ["#FF6B00", "#E11D74", "#6D28D9", "#00A6A6"];
  return (
    <svg viewBox="0 0 100 98" aria-hidden="true" className={className}>
      <path d="M2 8H41L50 16L41 24H2Z" fill={a} />
      <path d="M2 30H57L66 38L57 46H2Z" fill={b} />
      <path d="M2 52H73L82 60L73 68H2Z" fill={c} />
      <path d="M2 74H89L98 82L89 90H2Z" fill={d} />
    </svg>
  );
}
