import { Clock3 } from "lucide-react";

export default function Timer({ secondsLeft, totalSeconds }) {
  const isLow = secondsLeft <= 20;
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${
        isLow ? "border-rose-400/30 bg-rose-400/10 text-rose-200" : "border-white/10 bg-white/[0.06] text-slate-200"
      }`}
      title={`${totalSeconds} seconds per question`}
    >
      <Clock3 size={16} />
      {minutes}:{String(seconds).padStart(2, "0")}
    </div>
  );
}
