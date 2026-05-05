const base =
  "w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/15";

export function Input({ label, className = "", ...props }) {
  return (
    <label className="block">
      {label && <span className="text-sm font-semibold text-slate-300">{label}</span>}
      <input className={`${base} ${label ? "mt-2" : ""} ${className}`} {...props} />
    </label>
  );
}

export function Textarea({ label, className = "", ...props }) {
  return (
    <label className="block">
      {label && <span className="text-sm font-semibold text-slate-300">{label}</span>}
      <textarea className={`${base} ${label ? "mt-2" : ""} ${className}`} {...props} />
    </label>
  );
}

export function Select({ label, children, className = "", ...props }) {
  return (
    <label className="block">
      {label && <span className="text-sm font-semibold text-slate-300">{label}</span>}
      <select className={`${base} ${label ? "mt-2" : ""} ${className}`} {...props}>
        {children}
      </select>
    </label>
  );
}
