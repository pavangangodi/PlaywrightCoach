import { BrainCircuit, LogOut } from "lucide-react";
import Button from "./Button.jsx";

export default function Header({ onHome, onLogout, user }) {
  return (
    <header className="border-b border-white/10 bg-[#0F172A]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <button className="flex items-center gap-3 text-left" onClick={onHome}>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500 text-white">
            <BrainCircuit size={21} />
          </span>
          <span>
            <span className="block text-sm font-bold text-white">Playwright Interview Coach</span>
            <span className="block text-xs text-slate-500">Strict, fair, scenario-driven practice</span>
          </span>
        </button>
        {user && (
          <Button variant="secondary" onClick={onLogout}>
            <LogOut size={17} />
            Logout
          </Button>
        )}
      </div>
    </header>
  );
}
