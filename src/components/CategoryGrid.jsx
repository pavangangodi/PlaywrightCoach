import {
  Bug,
  CloudCog,
  Code2,
  Crosshair,
  FlaskConical,
  Network,
  Radio
} from "lucide-react";

const iconMap = {
  "Playwright Basics": Code2,
  "Locators & Selectors": Crosshair,
  "Fixtures & Architecture": FlaskConical,
  "API Testing": Network,
  "Debugging & Failures": Bug,
  "CI/CD Integration": CloudCog,
  "Real-time Scenarios": Radio
};

export default function CategoryGrid({ categories }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {categories.map((category) => {
        const Icon = iconMap[category] || Code2;

        return (
          <div
            key={category}
            className="rounded-2xl border border-white/10 bg-white/[0.055] p-4 shadow-[0_18px_50px_rgba(2,6,23,0.22)] transition hover:-translate-y-0.5 hover:border-indigo-400/40 hover:bg-white/[0.08]"
          >
            <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-indigo-500/12 text-indigo-300 ring-1 ring-indigo-400/20">
              <Icon size={18} />
            </div>
            <p className="text-sm font-semibold text-slate-100">{category}</p>
          </div>
        );
      })}
    </div>
  );
}
