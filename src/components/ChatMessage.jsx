import { Bot, UserRound } from "lucide-react";
import ScoreBadge from "./ScoreBadge.jsx";

export default function ChatMessage({ message }) {
  const isUser = message.role === "user";

  return (
    <article className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-400/20">
          <Bot size={18} />
        </div>
      )}
      <div
        className={`max-w-3xl rounded-2xl px-4 py-3 shadow-sm ${
          isUser
            ? "bg-indigo-500 text-white"
            : message.type === "evaluation"
              ? "border border-white/10 bg-white/[0.08] text-slate-100"
              : "border border-white/10 bg-slate-950/50 text-slate-100"
        }`}
      >
        {message.type === "question" && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase text-indigo-300">
              <span>{message.category}</span>
              <span className="text-slate-600">/</span>
              <span>{message.difficulty}</span>
            </div>
            <p className="leading-7">{message.text}</p>
          </div>
        )}

        {message.type === "answer" && <p className="whitespace-pre-wrap leading-7">{message.text}</p>}

        {message.type === "interviewer" && (
          <div className="space-y-2">
            {message.label && (
              <p className="text-xs font-bold uppercase text-indigo-300">{message.label}</p>
            )}
            <p className="leading-7">{message.text}</p>
          </div>
        )}

        {message.type === "evaluation" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-100">Evaluation</h3>
              <ScoreBadge score={message.evaluation.score} />
            </div>
            <Section title="Feedback" text={message.evaluation.feedback} />
            <Section title="Correct answer" text={message.evaluation.correctAnswer} />
            <List title="Improve next answer" items={message.evaluation.improvementSuggestions} />
          </div>
        )}
      </div>
      {isUser && (
        <div className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-400/12 text-emerald-300 ring-1 ring-emerald-400/20">
          <UserRound size={18} />
        </div>
      )}
    </article>
  );
}

function Section({ title, text }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-bold uppercase text-slate-500">{title}</h4>
      <p className="leading-7 text-slate-300">{text}</p>
    </div>
  );
}

function List({ title, items = [] }) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h4>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-sm leading-6 text-slate-300">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
