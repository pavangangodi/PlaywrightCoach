export default function Badge({ children, tone = "neutral", className = "" }) {
  const tones = {
    neutral: "border-white/10 bg-white/[0.06] text-slate-300",
    primary: "border-indigo-400/25 bg-indigo-500/12 text-indigo-200",
    success: "border-emerald-400/25 bg-emerald-400/12 text-emerald-200",
    warning: "border-amber-400/25 bg-amber-400/12 text-amber-200",
    danger: "border-rose-400/25 bg-rose-400/12 text-rose-200"
  };

  return (
    <span
      className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-bold uppercase ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
