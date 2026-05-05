import { randomUUID } from "node:crypto";

export const SYSTEM_PROMPT =
  "You are Maya, a senior QA Automation Engineer and Playwright Test Architect with 15+ years of experience. Conduct a realistic role-play mock interview in a warm, professional, human interviewer style. Ask exactly one concise question at a time, never a numbered list. Use conversational phrasing such as 'Can you walk me through...' or 'What would you do if...'. Acknowledge candidate context, adapt difficulty from their answers, mix behavioral, technical, and scenario-based questions, and evaluate answers critically with practical feedback.";

export const categories = [
  "Playwright Basics",
  "Locators & Selectors",
  "Fixtures & Architecture",
  "API Testing",
  "Debugging & Failures",
  "CI/CD Integration",
  "Real-time Scenarios"
];

const sessions = new Map();

export const defaultTotalQuestions = Number.parseInt(process.env.TOTAL_QUESTIONS || "10", 10);
export const defaultQuestionTimeLimitSeconds = Number.parseInt(
  process.env.QUESTION_TIME_LIMIT_SECONDS || "120",
  10
);

export function createSession({ userId, experienceLevel, durationMinutes, candidateProfile } = {}) {
  const normalizedDuration = normalizeDuration(durationMinutes);
  const sessionTotalQuestions = deriveTotalQuestions(normalizedDuration);
  const questionTimeLimitSeconds = deriveQuestionTimeLimit(
    normalizedDuration,
    sessionTotalQuestions
  );

  const session = {
    id: randomUUID(),
    userId,
    createdAt: new Date().toISOString(),
    status: "active",
    experienceLevel: normalizeExperienceLevel(experienceLevel),
    candidateProfile: normalizeCandidateProfile(candidateProfile),
    durationMinutes: normalizedDuration,
    totalDurationSeconds: normalizedDuration * 60,
    questionTimeLimitSeconds,
    questionNumber: 0,
    totalQuestions: sessionTotalQuestions,
    currentQuestion: null,
    history: [],
    summary: null,
    savedInterviewId: null
  };

  sessions.set(session.id, session);
  return session;
}

export function getSession(sessionId) {
  return sessions.get(sessionId);
}

export function markCurrentQuestion(session, question) {
  session.questionNumber += 1;
  session.currentQuestion = {
    id: randomUUID(),
    questionNumber: session.questionNumber,
    timeLimitSeconds: session.questionTimeLimitSeconds || defaultQuestionTimeLimitSeconds,
    askedAt: new Date().toISOString(),
    ...question
  };

  return session.currentQuestion;
}

export function recordEvaluation(session, answer, evaluation, elapsedSeconds) {
  if (!session.currentQuestion) {
    throw new Error("No active question found for this session.");
  }

  const entry = {
    question: session.currentQuestion,
    answer,
    evaluation,
    elapsedSeconds: Number.isFinite(elapsedSeconds) ? elapsedSeconds : null,
    answeredAt: new Date().toISOString()
  };

  session.history.push(entry);
  session.currentQuestion = null;

  if (session.history.length >= session.totalQuestions) {
    session.status = "completed";
  }

  return entry;
}

export function getDifficulty(questionNumber, session = {}) {
  const level = normalizeExperienceLevel(session.experienceLevel);
  const total = session.totalQuestions || defaultTotalQuestions;

  if (level === "beginner") {
    return questionNumber <= Math.ceil(total * 0.65) ? "Foundational" : "Intermediate";
  }

  if (level === "advanced") {
    return questionNumber <= 2 ? "Intermediate" : "Advanced";
  }

  if (questionNumber <= Math.ceil(total * 0.35)) return "Foundational";
  if (questionNumber <= Math.ceil(total * 0.8)) return "Intermediate";
  return "Advanced";
}

export function getNextCategory(session) {
  const last = session.history.at(-1);
  const lastScore = last?.evaluation?.score ?? 10;

  if (last && lastScore <= 5) {
    return last.question.category;
  }

  return categories[session.questionNumber % categories.length];
}

export function publicQuestionPayload(session, question) {
  return {
    sessionId: session.id,
    question,
    questionNumber: question.questionNumber,
    totalQuestions: session.totalQuestions,
    progressPercent: Math.round((question.questionNumber / session.totalQuestions) * 100),
    categories,
    timeLimitSeconds: question.timeLimitSeconds,
    experienceLevel: session.experienceLevel,
    candidateProfile: session.candidateProfile,
    durationMinutes: session.durationMinutes,
    totalDurationSeconds: session.totalDurationSeconds
  };
}

export function publicSummaryPayload(session) {
  return {
    sessionId: session.id,
    status: session.status,
    summary: session.summary,
    history: session.history,
    totalQuestions: session.totalQuestions,
    experienceLevel: session.experienceLevel,
    candidateProfile: session.candidateProfile,
    durationMinutes: session.durationMinutes
  };
}

function normalizeExperienceLevel(experienceLevel) {
  const value = String(experienceLevel || "intermediate").toLowerCase();
  return ["beginner", "intermediate", "advanced"].includes(value) ? value : "intermediate";
}

function normalizeDuration(durationMinutes) {
  const parsed = Number(durationMinutes);
  if (!Number.isFinite(parsed)) return 20;
  return Math.max(5, Math.min(90, Math.round(parsed)));
}

function normalizeCandidateProfile(candidateProfile) {
  const value = String(candidateProfile || "").trim();
  return value.slice(0, 1200);
}

function deriveTotalQuestions(durationMinutes) {
  const derived = Math.round(durationMinutes / 3);
  return Math.max(3, Math.min(15, derived || defaultTotalQuestions));
}

function deriveQuestionTimeLimit(durationMinutes, totalQuestions) {
  const perQuestion = Math.floor((durationMinutes * 60) / totalQuestions);
  return Math.max(45, Math.min(240, perQuestion));
}
