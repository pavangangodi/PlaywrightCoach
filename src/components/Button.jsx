export default function Button({
  children,
  variant = "primary",
  className = "",
  disabled = false,
  ...props
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:scale-100";
  const styles = {
    primary:
      "bg-indigo-500 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_18px_42px_rgba(99,102,241,0.38)] hover:bg-indigo-400",
    secondary:
      "border border-white/10 bg-white/[0.06] text-slate-100 hover:border-white/20 hover:bg-white/[0.1]",
    ghost: "text-slate-300 hover:bg-white/[0.06] hover:text-white",
    success:
      "bg-emerald-500 text-slate-950 shadow-[0_18px_42px_rgba(34,197,94,0.28)] hover:bg-emerald-400"
  };

  return (
    <button className={`${base} ${styles[variant]} ${className}`} disabled={disabled} {...props}>
      {children}
    </button>
  );
}
