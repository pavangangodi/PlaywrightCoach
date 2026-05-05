import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  Gauge,
  HelpCircle,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  MessageSquareText,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
  UserRound,
  Volume2
} from "lucide-react";
import Button from "./components/Button.jsx";
import Badge from "./components/Badge.jsx";
import Card from "./components/Card.jsx";
import CategoryGrid from "./components/CategoryGrid.jsx";
import ChatMessage from "./components/ChatMessage.jsx";
import { Input, Select, Textarea } from "./components/Input.jsx";
import ProgressBar from "./components/ProgressBar.jsx";
import ScoreBadge from "./components/ScoreBadge.jsx";
import Timer from "./components/Timer.jsx";
import {
  answerQuestion,
  clearAuthToken,
  createQuestion,
  evaluateAnswer,
  getAuthToken,
  getMe,
  listInterviews,
  listQuestions,
  loginUser,
  logoutUser,
  nextQuestion,
  registerUser,
  setAuthToken,
  startInterview
} from "./lib/api.js";

const categories = [
  "Playwright Basics",
  "Locators & Selectors",
  "Fixtures & Architecture",
  "API Testing",
  "Debugging & Failures",
  "CI/CD Integration",
  "Real-time Scenarios"
];

const durationOptions = [10, 20, 30, 45, 60];

const interviewTransition =
  "That sounds good. Thanks for sharing. I'll keep the questions close to your background and experience level. Let's move into the technical round.";

const emptyInterview = {
  sessionId: null,
  question: null,
  questionNumber: 0,
  totalQuestions: 0,
  progressPercent: 0,
  timeLimitSeconds: 120,
  durationMinutes: 20,
  experienceLevel: "intermediate",
  stage: "idle",
  candidateProfile: "",
  messages: [],
  history: [],
  summary: null,
  completed: false
};

export default function App() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("auth");
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [setup, setSetup] = useState({
    experienceLevel: "intermediate",
    durationMinutes: 20,
    voiceMode: true
  });
  const [interview, setInterview] = useState(emptyInterview);
  const [answer, setAnswer] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [interviews, setInterviews] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [questionForm, setQuestionForm] = useState({ title: "", question: "" });
  const [answerDrafts, setAnswerDrafts] = useState({});
  const answerStartedAtRef = useRef(null);
  const chatEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const speechTimeoutRef = useRef(null);

  useEffect(() => {
    async function bootstrap() {
      if (!getAuthToken()) return;

      setLoading(true);
      try {
        const data = await getMe();
        setUser(data.user);
        setPage("dashboard");
        await refreshData();
      } catch {
        clearAuthToken();
      } finally {
        setLoading(false);
      }
    }

    bootstrap();
  }, []);

  useEffect(() => {
    if (page !== "interview" || !interview.question || loading || interview.completed) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [page, interview.question, interview.completed, loading]);

  useEffect(() => {
    if (!window.speechSynthesis) return undefined;

    const loadVoices = () => {
      setAvailableVoices(window.speechSynthesis.getVoices());
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      if (window.speechSynthesis?.onvoiceschanged === loadVoices) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [interview.messages, loading]);

  useEffect(() => {
    if (voiceEnabled && page === "interview") {
      const latestAssistantMessage = interview.messages.filter((message) => message.role === "assistant").at(-1);

      if (latestAssistantMessage?.text) {
        speak(latestAssistantMessage.text);
      }
    }
  }, [voiceEnabled, page, interview.messages.at(-1)?.id]);

  const currentAverageScore = useMemo(() => {
    const scores = interview.history.map((item) => item.evaluation?.score).filter(Number.isFinite);
    if (!scores.length) return 0;
    return Number((scores.reduce((total, score) => total + score, 0) / scores.length).toFixed(1));
  }, [interview.history]);

  async function refreshData() {
    const [historyData, questionData] = await Promise.all([listInterviews(), listQuestions()]);
    setInterviews(historyData.interviews || []);
    setQuestions(questionData.questions || []);
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const data =
        authMode === "register" ? await registerUser(authForm) : await loginUser(authForm);
      setAuthToken(data.token);
      setUser(data.user);
      setPage("dashboard");
      setAuthForm({ name: "", email: "", password: "" });
      await refreshData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await logoutUser();
    } catch {
      // Local logout should still happen if the server session is already gone.
    }

    clearAuthToken();
    stopSpeech();
    recognitionRef.current?.abort?.();
    setUser(null);
    setInterview(emptyInterview);
    setAnswer("");
    setError("");
    setPage("auth");
  }

  async function handleStartInterview() {
    setError("");
    setVoiceEnabled(setup.voiceMode);
    stopSpeech();
    setInterview({
      ...emptyInterview,
      stage: "intro",
      durationMinutes: setup.durationMinutes,
      experienceLevel: setup.experienceLevel,
      messages: [
        {
          id: crypto.randomUUID(),
          type: "interviewer",
          role: "assistant",
          text: buildInterviewerIntro(user?.name),
          label: "Interviewer introduction"
        }
      ]
    });
    setAnswer("");
    setSecondsLeft(0);
    setPage("interview");
  }

  async function handleSubmitAnswer(event) {
    event.preventDefault();
    if (!answer.trim()) return;

    if (interview.stage === "intro") {
      await handleIntroAnswer();
      return;
    }

    if (!interview.question) return;

    setLoading(true);
    setError("");
    stopSpeech();

    const elapsedSeconds = answerStartedAtRef.current
      ? Math.round((Date.now() - answerStartedAtRef.current) / 1000)
      : interview.timeLimitSeconds - secondsLeft;
    const userMessage = {
      id: crypto.randomUUID(),
      type: "answer",
      role: "user",
      text: answer.trim()
    };
    const messagesWithAnswer = [...interview.messages, userMessage];
    let messagesForError = messagesWithAnswer;

    try {
      const evaluation = await evaluateAnswer({
        sessionId: interview.sessionId,
        answer: answer.trim(),
        elapsedSeconds
      });
      const nextHistory = [...interview.history, evaluation.historyItem];
      const reactionMessage = {
        id: crypto.randomUUID(),
        type: "interviewer",
        role: "assistant",
        text: buildReactionMessage(evaluation.historyItem?.evaluation?.score),
        label: "Interviewer reaction"
      };

      setAnswer("");

      if (evaluation.isComplete) {
        const wrapUpMessage = {
          id: crypto.randomUUID(),
          type: "interviewer",
          role: "assistant",
          text: "Thanks for your time today. I'm putting together your feedback now, including strengths, weak spots, and what to practice next.",
          label: "Wrap-up"
        };
        const completed = {
          ...interview,
          messages: [...messagesWithAnswer, wrapUpMessage],
          history: evaluation.history || nextHistory,
          summary: evaluation.summary,
          question: null,
          progressPercent: 100,
          completed: true
        };
        setInterview(completed);
        await refreshData();
        await wait(1200);
        setPage("summary");
        return;
      }

      const messagesWithReaction = [...messagesWithAnswer, reactionMessage];
      messagesForError = messagesWithReaction;
      setInterview((current) => ({
        ...current,
        messages: messagesWithReaction,
        history: nextHistory
      }));
      await wait(650);

      const next = await nextQuestion(interview.sessionId);
      const nextInterview = mapQuestionToInterview(
        next,
        messagesWithReaction,
        nextHistory,
        interview.candidateProfile
      );
      setInterview(nextInterview);
      setSecondsLeft(next.timeLimitSeconds);
      answerStartedAtRef.current = Date.now();
    } catch (err) {
      setError(err.message);
      setInterview((current) => ({ ...current, messages: messagesForError }));
    } finally {
      setLoading(false);
    }
  }

  async function handleIntroAnswer() {
    setLoading(true);
    setError("");

    const profile = answer.trim();
    const userMessage = {
      id: crypto.randomUUID(),
      type: "answer",
      role: "user",
      text: profile
    };
    const transitionMessage = {
      id: crypto.randomUUID(),
      type: "interviewer",
      role: "assistant",
      text: interviewTransition,
      label: "Transition"
    };
    const warmupMessages = [...interview.messages, userMessage, transitionMessage];

    setAnswer("");
    setInterview((current) => ({
      ...current,
      candidateProfile: profile,
      messages: warmupMessages
    }));

    try {
      await wait(900);
      const data = await startInterview({
        ...setup,
        candidateProfile: profile
      });
      const nextInterview = mapQuestionToInterview(data, warmupMessages, [], profile);
      setInterview(nextInterview);
      setSecondsLeft(data.timeLimitSeconds);
      answerStartedAtRef.current = Date.now();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Voice input is not supported in this browser. Use Chrome or type your answer.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript)
        .filter(Boolean)
        .join(" ");
      setAnswer((current) => `${current}${current ? " " : ""}${transcript}`.trim());
    };
    recognition.onerror = () => setError("Voice input stopped. You can try again or type your answer.");
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }

  function stopListening() {
    recognitionRef.current?.stop?.();
    setIsListening(false);
  }

  function stopSpeech() {
    if (speechTimeoutRef.current) {
      window.clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    window.speechSynthesis?.cancel();
  }

  function speak(text, retryCount = 0) {
    if (!window.speechSynthesis || !text) return;
    stopSpeech();

    const voices = availableVoices.length
      ? availableVoices
      : window.speechSynthesis.getVoices();

    if (!voices.length && retryCount < 3) {
      speechTimeoutRef.current = window.setTimeout(() => speak(text, retryCount + 1), 220);
      return;
    }

    const selectedVoice = pickNaturalVoice(voices);
    const utterance = new SpeechSynthesisUtterance(prepareSpeechText(text));

    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang || "en-US";
    } else {
      utterance.lang = "en-US";
    }

    utterance.rate = 0.88;
    utterance.pitch = 1.04;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  }

  async function handleAskQuestion(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      await createQuestion(questionForm);
      setQuestionForm({ title: "", question: "" });
      await refreshData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminAnswer(questionId) {
    setLoading(true);
    setError("");

    try {
      await answerQuestion(questionId, answerDrafts[questionId] || "");
      setAnswerDrafts((current) => ({ ...current, [questionId]: "" }));
      await refreshData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function navigate(nextPage) {
    setError("");
    setPage(nextPage);
  }

  if (!user) {
    return (
      <AuthPage
        authForm={authForm}
        authMode={authMode}
        error={error}
        loading={loading}
        setAuthForm={setAuthForm}
        setAuthMode={setAuthMode}
        onSubmit={handleAuthSubmit}
      />
    );
  }

  return (
    <AppShell user={user} page={page} onNavigate={navigate} onLogout={handleLogout}>
      {page === "dashboard" && (
        <Dashboard
          user={user}
          interviews={interviews}
          questions={questions}
          onStart={() => navigate("setup")}
          onHistory={() => navigate("history")}
          onQuestions={() => navigate("qa")}
          onResults={() => navigate("results")}
        />
      )}

      {page === "setup" && (
        <SetupPage
          setup={setup}
          setSetup={setSetup}
          loading={loading}
          error={error}
          onStart={handleStartInterview}
          onCancel={() => navigate("dashboard")}
        />
      )}

      {page === "interview" && (
        <InterviewPage
          answer={answer}
          averageScore={currentAverageScore}
          chatEndRef={chatEndRef}
          error={error}
          interview={interview}
          isListening={isListening}
          loading={loading}
          secondsLeft={secondsLeft}
          setAnswer={setAnswer}
          voiceEnabled={voiceEnabled}
          onReplay={() => speak(getCurrentPromptText(interview))}
          onSubmitAnswer={handleSubmitAnswer}
          onStartListening={startListening}
          onStopListening={stopListening}
          onStopVoice={stopSpeech}
          onReset={() => {
            stopSpeech();
            navigate("setup");
          }}
        />
      )}

      {page === "summary" && (
        <SummaryPage
          interview={interview}
          loading={loading}
          onRestart={() => navigate("setup")}
          onHistory={() => navigate("history")}
        />
      )}

      {page === "history" && <HistoryPage interviews={interviews} title="Interviews" />}
      {page === "results" && <HistoryPage interviews={interviews} title="Results" />}

      {page === "profile" && <ProfilePage user={user} interviews={interviews} questions={questions} />}

      {page === "qa" && (
        <QAPage
          answerDrafts={answerDrafts}
          error={error}
          isAdmin={user.role === "admin"}
          loading={loading}
          questionForm={questionForm}
          questions={questions}
          setAnswerDrafts={setAnswerDrafts}
          setQuestionForm={setQuestionForm}
          onAdminAnswer={handleAdminAnswer}
          onAskQuestion={handleAskQuestion}
        />
      )}
    </AppShell>
  );
}

function AuthPage({ authForm, authMode, error, loading, setAuthForm, setAuthMode, onSubmit }) {
  const isRegistering = authMode === "register";
  const features = [
    ["Voice mock rounds", "Hear interview questions and answer with microphone support."],
    ["Adaptive Playwright prompts", "Questions shift by level, timing, and previous performance."],
    ["Final coaching report", "Review strengths, gaps, expected answers, and next actions at the end."],
    ["Saved progress", "Every completed interview is stored in your account history."]
  ];

  return (
    <main className="min-h-screen overflow-hidden bg-[#0F172A] text-slate-100">
      <div className="absolute inset-x-0 top-0 h-[520px] bg-gradient-to-br from-indigo-500/24 via-slate-950 to-emerald-500/10" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-7xl grid-cols-12 gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <section className="col-span-12 flex flex-col justify-center py-12 lg:col-span-7">
          <div className="max-w-3xl">
            <div className="mb-7 inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-semibold text-slate-200 backdrop-blur-xl">
              <ShieldCheck className="text-emerald-300" size={17} />
              Premium Playwright interview practice
            </div>
            <h1 className="text-5xl font-black leading-tight text-white sm:text-6xl lg:text-7xl">
              Crack Playwright Interviews with AI
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
              Practice real interview scenarios and get instant feedback with a voice-enabled
              Playwright mock interviewer, adaptive questions, and final coaching reports.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button type="button" onClick={() => setAuthMode("register")}>
                <Sparkles size={18} />
                Start Interview
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}
              >
                <Play size={18} />
                View Demo
              </Button>
            </div>
          </div>

          <div id="features" className="mt-12 grid gap-4 sm:grid-cols-2">
            {features.map(([title, text]) => (
              <Card key={title} className="p-5">
                <p className="font-bold text-white">{title}</p>
                <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
              </Card>
            ))}
          </div>
        </section>

        <section className="col-span-12 flex items-center lg:col-span-5">
          <Card className="w-full p-6">
            <div className="mb-6">
              <p className="text-sm font-semibold text-indigo-300">Secure workspace</p>
              <h2 className="mt-2 text-2xl font-black text-white">
                {isRegistering ? "Create your account" : "Welcome back"}
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                {isRegistering
                  ? "The first registered user becomes admin automatically."
                  : "Login to continue your interview history."}
              </p>
            </div>

            <div className="mb-5 grid grid-cols-2 rounded-xl border border-white/10 bg-slate-950/60 p-1">
              <button
                className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                  !isRegistering ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white"
                }`}
                onClick={() => setAuthMode("login")}
                type="button"
              >
                Login
              </button>
              <button
                className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                  isRegistering ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white"
                }`}
                onClick={() => setAuthMode("register")}
                type="button"
              >
                Register
              </button>
            </div>

            <form className="space-y-4" onSubmit={onSubmit}>
              {isRegistering && (
                <Input
                  label="Name"
                  value={authForm.name}
                  onChange={(event) =>
                    setAuthForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              )}
              <Input
                label="Email"
                type="email"
                value={authForm.email}
                onChange={(event) =>
                  setAuthForm((current) => ({ ...current, email: event.target.value }))
                }
              />
              <Input
                label="Password"
                type="password"
                value={authForm.password}
                onChange={(event) =>
                  setAuthForm((current) => ({ ...current, password: event.target.value }))
                }
              />
              {error && <ErrorMessage>{error}</ErrorMessage>}
              <Button className="w-full" disabled={loading}>
                {loading ? <Loader2 className="animate-spin" size={18} /> : <UserPlus size={18} />}
                {isRegistering ? "Create Account" : "Login"}
              </Button>
            </form>
          </Card>
        </section>
      </div>
    </main>
  );
}

function AppShell({ children, page, user, onNavigate, onLogout }) {
  const navItems = [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["history", "Interviews", History],
    ["results", "Results", BarChart3],
    ["profile", "Profile", UserRound],
    ["qa", "Q&A", HelpCircle]
  ];

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-white/10 bg-slate-950/75 p-5 backdrop-blur-xl lg:block">
        <button className="flex items-center gap-3 text-left" onClick={() => onNavigate("dashboard")}>
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-500 text-white shadow-[0_18px_42px_rgba(99,102,241,0.34)]">
            <Code2 size={22} />
          </span>
          <span>
            <span className="block text-sm font-black text-white">Playwright Coach</span>
            <span className="block text-xs text-slate-500">AI interview studio</span>
          </span>
        </button>

        <nav className="mt-10 space-y-2">
          {navItems.map(([id, label, Icon]) => (
            <button
              key={id}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                page === id
                  ? "bg-indigo-500 text-white shadow-[0_16px_42px_rgba(99,102,241,0.25)]"
                  : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
              }`}
              onClick={() => onNavigate(id)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        <Card className="mt-10 p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">Current role</p>
          <p className="mt-2 text-sm font-bold capitalize text-white">{user.role}</p>
          <p className="mt-1 truncate text-xs text-slate-500">{user.email}</p>
        </Card>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0F172A]/82 backdrop-blur-xl">
          <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div>
              <p className="text-xs font-semibold uppercase text-indigo-300">Developer interview platform</p>
              <h1 className="text-xl font-black text-white">Playwright Interview Coach</h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="hidden items-center gap-3 rounded-xl border border-white/10 bg-white/[0.055] px-3 py-2 sm:flex">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-400/15 text-emerald-300">
                  <UserRound size={16} />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">{user.name}</p>
                  <p className="text-xs capitalize text-slate-500">{user.role}</p>
                </div>
              </div>
              <Button variant="secondary" onClick={onLogout}>
                <LogOut size={17} />
                Logout
              </Button>
            </div>
            <nav className="flex gap-2 overflow-x-auto lg:hidden">
              {navItems.map(([id, label, Icon]) => (
                <button
                  key={id}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                    page === id ? "bg-indigo-500 text-white" : "border border-white/10 text-slate-300"
                  }`}
                  onClick={() => onNavigate(id)}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </nav>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

function Dashboard({ user, interviews, questions, onStart, onHistory, onQuestions, onResults }) {
  const total = interviews.length;
  const average = total
    ? Number(
        (
          interviews.reduce((sum, item) => sum + (item.summary?.overallScore || 0), 0) / total
        ).toFixed(1)
      )
    : 0;
  const progress = Math.min(100, Math.round((total / 5) * 100));
  const recentScore = interviews[0]?.summary?.overallScore || 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="grid grid-cols-12 gap-6">
        <Card className="col-span-12 overflow-hidden p-6 lg:col-span-8">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-emerald-300">Welcome, {user.name}</p>
            <h2 className="mt-3 text-4xl font-black tracking-tight text-white">
              Crack Playwright Interviews with AI
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-400">
              Practice real interview scenarios and get instant feedback through timed voice
              rounds, adaptive Playwright questions, and polished final scorecards.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={onStart}>
                <Play size={18} />
                Start New Interview
              </Button>
              <Button variant="secondary" onClick={onResults}>
                <Trophy size={18} />
                View Results
              </Button>
            </div>
          </div>
        </Card>

        <Card className="col-span-12 p-6 lg:col-span-4">
          <p className="text-sm font-semibold text-slate-400">Readiness progress</p>
          <div className="mt-5 flex items-end gap-3">
            <span className="text-5xl font-black text-white">{progress}</span>
            <span className="pb-2 text-slate-500">%</span>
          </div>
          <div className="mt-5">
            <ProgressBar value={progress} />
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-400">
            Complete five interviews to establish a reliable benchmark.
          </p>
        </Card>
      </section>

      <section className="grid grid-cols-12 gap-4">
        <MetricCard label="Total interviews" value={total} icon={<MessageSquareText size={20} />} />
        <MetricCard label="Average score" value={`${average}/10`} icon={<Gauge size={20} />} />
        <MetricCard label="Recent Performance" value={recentScore ? `${recentScore}/10` : "New"} icon={<BookOpen size={20} />} />
      </section>

      <section className="grid grid-cols-12 gap-6">
        <Card className="col-span-12 p-5 xl:col-span-8">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-white">Interview coverage</h3>
              <p className="mt-1 text-sm text-slate-500">Core Playwright topics used for adaptive practice.</p>
            </div>
          </div>
          <CategoryGrid categories={categories} />
        </Card>

        <Card className="col-span-12 p-5 xl:col-span-4">
          <h3 className="text-lg font-black text-white">Quick actions</h3>
          <div className="mt-5 space-y-3">
            <ActionRow title="Take a new interview" text="Pick level, duration, and voice mode." onClick={onStart} />
            <ActionRow title="Review history" text="Open saved interview attempts." onClick={onHistory} />
            <ActionRow title="Ask a doubt" text="Use the admin Q&A workspace." onClick={onQuestions} />
          </div>
        </Card>
      </section>
    </div>
  );
}

function SetupPage({ setup, setSetup, loading, error, onStart, onCancel }) {
  return (
    <div className="mx-auto max-w-5xl">
      <Card className="p-6">
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-4">
            <p className="text-sm font-semibold text-indigo-300">Interview setup</p>
            <h2 className="mt-3 text-3xl font-black text-white">Tune your mock round</h2>
            <p className="mt-4 text-sm leading-7 text-slate-400">
              Choose the experience level and duration. The question count and timer adjust automatically.
            </p>
          </div>

          <div className="col-span-12 space-y-5 lg:col-span-8">
            <div className="grid gap-4 md:grid-cols-3">
              {["beginner", "intermediate", "advanced"].map((level) => (
                <button
                  key={level}
                  className={`rounded-2xl border p-5 text-left transition ${
                    setup.experienceLevel === level
                      ? "border-indigo-400 bg-indigo-500/14"
                      : "border-white/10 bg-slate-950/40 hover:border-white/20 hover:bg-white/[0.06]"
                  }`}
                  onClick={() => setSetup((current) => ({ ...current, experienceLevel: level }))}
                >
                  <p className="text-sm font-black capitalize text-white">{level}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    {level === "beginner" && "Fundamentals, locators, fixtures, and practical basics."}
                    {level === "intermediate" && "Scenarios, debugging, API setup, and CI decisions."}
                    {level === "advanced" && "Architecture, scale, flakiness, governance, and tradeoffs."}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Select
                label="Interview time"
                value={setup.durationMinutes}
                onChange={(event) =>
                  setSetup((current) => ({ ...current, durationMinutes: Number(event.target.value) }))
                }
              >
                {durationOptions.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </Select>

              <label className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/40 p-4">
                <span>
                  <span className="block text-sm font-bold text-white">Voice mode</span>
                  <span className="text-sm text-slate-500">Read questions aloud and allow microphone answers.</span>
                </span>
                <input
                  className="h-5 w-5 accent-indigo-500"
                  type="checkbox"
                  checked={setup.voiceMode}
                  onChange={(event) =>
                    setSetup((current) => ({ ...current, voiceMode: event.target.checked }))
                  }
                />
              </label>
            </div>

            {error && <ErrorMessage>{error}</ErrorMessage>}

            <div className="flex flex-wrap gap-3">
              <Button onClick={onStart} disabled={loading}>
                {loading ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
                Start Interview
              </Button>
              <Button variant="secondary" onClick={onCancel}>
                Back
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function InterviewPage({
  answer,
  averageScore,
  chatEndRef,
  error,
  interview,
  isListening,
  loading,
  secondsLeft,
  setAnswer,
  voiceEnabled,
  onReplay,
  onSubmitAnswer,
  onStartListening,
  onStopListening,
  onStopVoice,
  onReset
}) {
  const [showHint, setShowHint] = useState(false);
  const isIntroStage = interview.stage === "intro";
  const signals = interview.question?.expectedSignals || [];
  const promptText = getCurrentPromptText(interview);
  const promptLabel = isIntroStage ? "Conversation warm-up" : interview.question?.category;
  const promptTitle = isIntroStage ? "Meet your interviewer" : "Question panel";
  const promptBadge = isIntroStage ? "Intro" : interview.question?.difficulty;
  const editorTitle = isIntroStage ? "Introduce yourself" : "Respond like a real interview";
  const editorPlaceholder = isIntroStage
    ? "Tell Maya about your role, automation experience, Playwright exposure, project background, and the kind of role you are preparing for..."
    : "// Explain your Playwright approach, tradeoffs, and example implementation...";
  const submitLabel = isIntroStage ? "Continue to Interview" : "Submit Answer";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap items-center gap-4">
          {isIntroStage ? (
            <Badge tone="success">Warm-up conversation</Badge>
          ) : (
            <Timer secondsLeft={secondsLeft} totalSeconds={interview.timeLimitSeconds} />
          )}
          <div className="min-w-56">
            <ProgressBar value={interview.progressPercent} />
            <p className="mt-2 text-xs text-slate-500">
              {isIntroStage
                ? "Maya is learning your background before the first question"
                : `Question ${interview.questionNumber}/${interview.totalQuestions} | ${interview.experienceLevel}`}
            </p>
          </div>
          {!isIntroStage && <ScoreBadge score={averageScore} />}
        </div>
        <div className="flex flex-wrap gap-2">
          {voiceEnabled && (
            <>
              <Button variant="secondary" onClick={onReplay} disabled={!promptText}>
                <Volume2 size={17} />
                Replay
              </Button>
              <Button variant="secondary" onClick={onStopVoice}>
                <MicOff size={17} />
                Stop Voice
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={onReset}>
            <RotateCcw size={17} />
            Setup
          </Button>
        </div>
      </Card>

      <section className="grid min-h-[calc(100vh-220px)] grid-cols-12 gap-5">
        <Card className="col-span-12 flex flex-col p-5 lg:col-span-5">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-indigo-300">{promptLabel}</p>
              <h2 className="mt-2 text-2xl font-black text-white">{promptTitle}</h2>
            </div>
            <Badge tone="primary">{promptBadge}</Badge>
          </div>

          <div className="rounded-2xl border border-indigo-400/20 bg-slate-950/55 p-5 shadow-[0_0_42px_rgba(99,102,241,0.12)]">
            <div className="mb-4 flex items-center gap-3 text-sm font-semibold text-indigo-200">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-indigo-300" />
              </span>
              {isIntroStage ? "Interviewer speaking" : "Maya is asking now"}
            </div>
            <p className="text-lg leading-8 text-slate-100">{promptText}</p>
          </div>

          {!isIntroStage && (
            <button
              type="button"
              className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.045] px-4 py-3 text-left text-sm font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              onClick={() => setShowHint((current) => !current)}
            >
              Hint toggle
              <span className="text-indigo-300">{showHint ? "Hide" : "Show"}</span>
            </button>
          )}

          {!isIntroStage && showHint && (
            <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/8 p-4">
              <p className="text-xs font-bold uppercase text-emerald-300">Expected signals</p>
              <ul className="mt-3 space-y-2">
                {signals.map((signal) => (
                  <li key={signal} className="flex gap-2 text-sm leading-6 text-slate-300">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />
                    {signal}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 min-h-0 flex-1 space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-slate-950/35 p-4">
            {interview.messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm font-medium text-slate-400">
                <Loader2 className="animate-spin" size={18} />
                {interview.completed
                  ? "Maya is preparing your feedback..."
                  : isIntroStage
                    ? "Maya is setting up your interview..."
                    : "Maya is preparing the next question..."}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </Card>

        <Card className="col-span-12 flex flex-col overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-slate-400">Answer editor</p>
              <h2 className="text-xl font-black text-white">{editorTitle}</h2>
            </div>
            <Code2 className="text-indigo-300" size={22} />
          </div>

          <form onSubmit={onSubmitAnswer} className="flex flex-1 flex-col">
            <textarea
              className="min-h-[420px] flex-1 resize-none border-0 bg-slate-950/80 p-6 font-mono text-sm leading-7 text-slate-100 outline-none placeholder:text-slate-600"
              placeholder={editorPlaceholder}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              disabled={loading || (!isIntroStage && !interview.question)}
            />
            {error && <ErrorMessage className="mx-5 mt-4">{error}</ErrorMessage>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 p-5">
              <div className="flex gap-2">
                {voiceEnabled &&
                  (isListening ? (
                    <Button variant="secondary" type="button" onClick={onStopListening}>
                      <MicOff size={18} />
                      Stop
                    </Button>
                  ) : (
                    <Button variant="secondary" type="button" onClick={onStartListening}>
                      <Mic size={18} />
                      Speak
                    </Button>
                  ))}
              </div>
              <Button disabled={loading || !answer.trim() || (!isIntroStage && !interview.question)}>
                {loading ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
                {submitLabel}
              </Button>
            </div>
          </form>
        </Card>
      </section>
    </div>
  );
}

function SummaryPage({ interview, loading, onRestart, onHistory }) {
  const summary = interview.summary;
  const score100 = Math.round((summary?.overallScore || 0) * 10);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Card className="p-6">
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-4">
            <ScoreRing value={score100} />
          </div>
          <div className="col-span-12 flex flex-col justify-center lg:col-span-8">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-sm font-bold text-emerald-300">
              <CheckCircle2 size={17} />
              Interview complete
            </div>
            <h2 className="text-4xl font-black text-white">Final feedback report</h2>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-400">{summary?.verdict}</p>
            <div className="mt-6 max-w-xl">
              <ProgressBar value={score100} />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={onRestart} disabled={loading}>
                {loading ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
                Retry Interview
              </Button>
              <Button variant="secondary" onClick={onHistory}>
                View History
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <section className="grid grid-cols-12 gap-5">
        <SummaryCard title="Strengths" items={summary?.strengths || []} tone="success" />
        <SummaryCard title="Weaknesses" items={summary?.weaknesses || []} tone="warning" />
        <SummaryCard title="Suggestions" items={summary?.recommendedPlan || []} tone="primary" />
      </section>

      <QuestionReview history={interview.history} />
    </div>
  );
}

function HistoryPage({ interviews, title }) {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageTitle
        title={title}
        text="Completed interviews are stored per user with full question feedback."
      />
      <div className="space-y-4">
        {interviews.length === 0 && <EmptyState text="No completed interviews yet." />}
        {interviews.map((item) => (
          <details key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.055] p-5 backdrop-blur-xl">
            <summary className="cursor-pointer list-none">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-white">
                    {new Date(item.completedAt).toLocaleString()} | {item.experienceLevel}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {item.totalQuestions} questions | {item.durationMinutes} minutes
                  </p>
                </div>
                <ScoreBadge score={item.summary?.overallScore || 0} />
              </div>
            </summary>
            <div className="mt-5 border-t border-white/10 pt-5">
              <p className="mb-4 text-sm leading-6 text-slate-400">{item.summary?.verdict}</p>
              <QuestionReview history={item.history || []} compact />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

function ProfilePage({ user, interviews, questions }) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageTitle title="Profile" text="Your account and workspace summary." />
      <Card className="p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500 text-2xl font-black text-white">
            {user.name?.[0]?.toUpperCase() || "U"}
          </div>
          <div>
            <h2 className="text-2xl font-black text-white">{user.name}</h2>
            <p className="text-sm text-slate-400">{user.email}</p>
            <p className="mt-2">
              <Badge tone="success">{user.role}</Badge>
            </p>
          </div>
        </div>
      </Card>
      <section className="grid grid-cols-12 gap-4">
        <MetricCard label="Completed interviews" value={interviews.length} icon={<History size={20} />} />
        <MetricCard label="Q&A questions" value={questions.length} icon={<HelpCircle size={20} />} />
        <MetricCard label="Workspace" value="Active" icon={<CheckCircle2 size={20} />} />
      </section>
    </div>
  );
}

function QAPage({
  answerDrafts,
  error,
  isAdmin,
  loading,
  questionForm,
  questions,
  setAnswerDrafts,
  setQuestionForm,
  onAdminAnswer,
  onAskQuestion
}) {
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-12 gap-6">
      <Card className="col-span-12 p-5 lg:col-span-4">
        <PageTitle title="Ask a Doubt" text="Use this space for Playwright doubts and app improvements." compact />
        <form className="mt-5 space-y-4" onSubmit={onAskQuestion}>
          <Input
            label="Title"
            value={questionForm.title}
            onChange={(event) =>
              setQuestionForm((current) => ({ ...current, title: event.target.value }))
            }
          />
          <Textarea
            label="Question"
            className="min-h-32 resize-none"
            value={questionForm.question}
            onChange={(event) =>
              setQuestionForm((current) => ({ ...current, question: event.target.value }))
            }
          />
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button disabled={loading}>
            {loading ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
            Submit
          </Button>
        </form>
      </Card>

      <section className="col-span-12 space-y-4 lg:col-span-8">
        {questions.length === 0 && <EmptyState text="No questions yet." />}
        {questions.map((item) => (
          <Card key={item.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-white">{item.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Asked by {item.userName} | {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
              <Badge tone={item.status === "answered" ? "success" : "warning"}>{item.status}</Badge>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-300">{item.question}</p>

            {item.answer ? (
              <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <p className="text-xs font-bold uppercase text-slate-500">Answer by {item.answeredBy}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">{item.answer}</p>
              </div>
            ) : (
              isAdmin && (
                <div className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                  <Textarea
                    className="min-h-24 resize-none"
                    placeholder="Write admin answer..."
                    value={answerDrafts[item.id] || ""}
                    onChange={(event) =>
                      setAnswerDrafts((current) => ({ ...current, [item.id]: event.target.value }))
                    }
                  />
                  <Button onClick={() => onAdminAnswer(item.id)} disabled={loading || !answerDrafts[item.id]?.trim()}>
                    Answer
                  </Button>
                </div>
              )
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}

function MetricCard({ label, value, icon }) {
  return (
    <Card className="col-span-12 p-5 md:col-span-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-400">{label}</span>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500/12 text-indigo-300 ring-1 ring-indigo-400/20">
          {icon}
        </span>
      </div>
      <p className="mt-4 text-3xl font-black text-white">{value}</p>
    </Card>
  );
}

function ActionRow({ title, text, onClick }) {
  return (
    <button
      className="w-full rounded-2xl border border-white/10 bg-slate-950/40 p-4 text-left transition hover:border-indigo-400/40 hover:bg-white/[0.06]"
      onClick={onClick}
    >
      <p className="font-bold text-white">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{text}</p>
    </button>
  );
}

function ScoreRing({ value }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-white/10 bg-slate-950/50 p-8 text-center">
      <div className="grid h-52 w-52 place-items-center rounded-full bg-[conic-gradient(#22C55E_var(--score),rgba(255,255,255,0.08)_0)] p-3" style={{ "--score": `${value}%` }}>
        <div className="grid h-full w-full place-items-center rounded-full bg-[#0F172A]">
          <div>
            <p className="text-5xl font-black text-white">{value}</p>
            <p className="text-sm font-bold text-slate-500">/100</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ title, items, tone }) {
  const color = {
    success: "bg-emerald-400",
    warning: "bg-amber-300",
    primary: "bg-indigo-400"
  }[tone];

  return (
    <Card className="col-span-12 p-5 lg:col-span-4">
      <h2 className="mb-4 text-sm font-bold uppercase text-slate-500">{title}</h2>
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-sm leading-6 text-slate-300">
            <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${color}`} />
            {item}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function QuestionReview({ history, compact = false }) {
  return (
    <Card className="p-5">
      {!compact && <h2 className="mb-5 text-lg font-black text-white">Question-by-question feedback</h2>}
      <div className="space-y-4">
        {history.map((item, index) => (
          <article key={item.question?.id || index} className="rounded-2xl border border-white/10 bg-slate-950/45 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">
                  Question {index + 1}: {item.question?.category}
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-300">{item.question?.question}</p>
              </div>
              <ScoreBadge score={item.evaluation?.score || 0} />
            </div>
            {!compact && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <ReviewBlock title="Your answer" text={item.answer} />
                <ReviewBlock title="Feedback" text={item.evaluation?.feedback} />
                <ReviewBlock title="Expected answer" text={item.evaluation?.correctAnswer} />
                <ReviewList title="Suggestions" items={item.evaluation?.improvementSuggestions || []} />
              </div>
            )}
          </article>
        ))}
      </div>
    </Card>
  );
}

function ReviewBlock({ title, text }) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-bold uppercase text-slate-500">{title}</h3>
      <p className="whitespace-pre-wrap text-sm leading-6 text-slate-300">{text}</p>
    </div>
  );
}

function ReviewList({ title, items }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">{title}</h3>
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

function PageTitle({ title, text, compact = false }) {
  return (
    <div className={compact ? "" : "mb-6"}>
      <p className="text-sm font-semibold text-indigo-300">Workspace</p>
      <h1 className={`${compact ? "text-2xl" : "text-3xl"} mt-2 font-black text-white`}>{title}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
    </div>
  );
}

function ErrorMessage({ children, className = "" }) {
  return (
    <p className={`rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200 ${className}`}>
      {children}
    </p>
  );
}

function EmptyState({ text }) {
  return (
    <Card className="p-6 text-center">
      <p className="text-sm text-slate-500">{text}</p>
    </Card>
  );
}

function buildInterviewerIntro(candidateName) {
  const firstName = String(candidateName || "").trim().split(/\s+/)[0];
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";

  return `${greeting} I'm Maya, your interviewer for today. I'll be assessing your Playwright and automation testing skills in a friendly technical round. Let's start with a quick introduction about yourself. You can include your current role, automation experience, Playwright exposure, and the kind of role you are preparing for.`;
}

function buildReactionMessage(score) {
  if (score >= 8) {
    return "Good answer. You touched the right Playwright concerns. Let's go a little deeper on the next one.";
  }

  if (score >= 5) {
    return "That's a fair approach. I want to hear a bit more practical reasoning on the next one.";
  }

  return "Thanks. I'll reframe the next one from a practical scenario angle so we can see your thinking step by step.";
}

function pickNaturalVoice(voices = []) {
  if (!voices.length) return null;

  const englishVoices = voices.filter((voice) => String(voice.lang || "").toLowerCase().startsWith("en"));
  const pool = englishVoices.length ? englishVoices : voices;

  return [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

function scoreVoice(voice) {
  const name = `${voice.name || ""} ${voice.lang || ""}`.toLowerCase();
  let score = 0;

  const preferredNames = [
    "microsoft aria",
    "microsoft jenny",
    "microsoft ava",
    "microsoft emma",
    "microsoft sonia",
    "google us english",
    "google uk english female",
    "samantha",
    "zira",
    "hazel",
    "heera",
    "natasha",
    "natural",
    "online"
  ];

  preferredNames.forEach((preferred, index) => {
    if (name.includes(preferred)) {
      score += 120 - index * 5;
    }
  });

  if (name.includes("en-us")) score += 12;
  if (name.includes("en-gb")) score += 8;
  if (name.includes("female")) score += 8;
  if (name.includes("natural")) score += 30;
  if (name.includes("online")) score += 16;
  if (voice.localService === false) score += 8;
  if (name.includes("david")) score -= 12;

  return score;
}

function prepareSpeechText(text) {
  return String(text || "")
    .replace(/\bCI\/CD\b/g, "C I, C D")
    .replace(/\bAPI\b/g, "A P I")
    .replace(/\bUI\b/g, "U I")
    .replace(/\bQA\b/g, "Q A")
    .replace(/\bQ(\d+)\b/g, "question $1")
    .replace(/getByRole/g, "get by role")
    .replace(/getByText/g, "get by text")
    .replace(/\s*\/\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function getCurrentPromptText(interview) {
  if (interview.question?.question) return interview.question.question;

  const latestAssistantMessage = interview.messages.filter((message) => message.role === "assistant").at(-1);
  return latestAssistantMessage?.text || "";
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}

function mapQuestionToInterview(data, existingMessages, existingHistory = [], candidateProfile = "") {
  const questionMessage = {
    id: data.question.id,
    type: "question",
    role: "assistant",
    text: data.question.question,
    category: data.question.category,
    difficulty: data.question.difficulty
  };

  return {
    sessionId: data.sessionId,
    question: data.question,
    questionNumber: data.questionNumber,
    totalQuestions: data.totalQuestions,
    progressPercent: data.progressPercent,
    timeLimitSeconds: data.timeLimitSeconds,
    durationMinutes: data.durationMinutes,
    experienceLevel: data.experienceLevel,
    stage: "technical",
    candidateProfile: candidateProfile || data.candidateProfile || "",
    messages: [...existingMessages, questionMessage],
    history: existingHistory,
    summary: null,
    completed: false
  };
}
