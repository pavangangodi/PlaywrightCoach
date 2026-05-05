export default function Card({ children, className = "", as: Component = "section" }) {
  return (
    <Component
      className={`rounded-2xl border border-white/10 bg-[#1E293B]/88 shadow-[0_24px_80px_rgba(2,6,23,0.32)] backdrop-blur-xl ${className}`}
    >
      {children}
    </Component>
  );
}
