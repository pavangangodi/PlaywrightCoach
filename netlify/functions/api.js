import crypto from "node:crypto";
import { getDeployStore, getStore } from "@netlify/blobs";
import { buildSummary, evaluateAnswer, generateQuestion } from "../../server/openaiService.js";
import {
  createSession,
  markCurrentQuestion,
  publicQuestionPayload,
  publicSummaryPayload,
  recordEvaluation
} from "../../server/sessionStore.js";

const storeName = "playwright-interview-coach";

const initialDatabase = {
  users: [],
  tokens: [],
  interviews: [],
  questions: [],
  sessions: {}
};

export default async function handler(req, context) {
  try {
    const url = new URL(req.url);
    const path = normalizePath(url.pathname);
    const method = req.method.toUpperCase();

    if (method === "GET" && path === "/health") {
      return jsonResponse({ ok: true });
    }

    const database = await readDatabase(context);

    if (method === "POST" && path === "/auth/register") {
      const result = createUser(database, await readJson(req));
      await writeDatabase(database, context);
      return jsonResponse(result, 201);
    }

    if (method === "POST" && path === "/auth/login") {
      const result = authenticateUser(database, await readJson(req));
      await writeDatabase(database, context);
      return jsonResponse(result);
    }

    const user = requireAuth(req, database);

    if (method === "GET" && path === "/me") {
      return jsonResponse({ user });
    }

    if (method === "POST" && path === "/auth/logout") {
      deleteToken(database, getBearerToken(req));
      await writeDatabase(database, context);
      return jsonResponse({ ok: true });
    }

    if (method === "GET" && path === "/interviews") {
      return jsonResponse({ interviews: listInterviewsForUser(database, user) });
    }

    if (path === "/questions") {
      if (method === "GET") {
        return jsonResponse({ questions: listQuestions(database) });
      }

      if (method === "POST") {
        const question = createQuestion(database, user, await readJson(req));
        await writeDatabase(database, context);
        return jsonResponse({ question }, 201);
      }
    }

    const answerMatch = path.match(/^\/questions\/([^/]+)\/answer$/);
    if (method === "POST" && answerMatch) {
      const { answer } = await readJson(req);
      const question = answerQuestion(database, user, answerMatch[1], answer);
      await writeDatabase(database, context);
      return jsonResponse({ question });
    }

    if (method === "POST" && path === "/start-interview") {
      const body = await readJson(req);
      const session = createSession({
        userId: user.id,
        experienceLevel: body.experienceLevel,
        durationMinutes: body.durationMinutes,
        candidateProfile: body.candidateProfile
      });
      const question = markCurrentQuestion(session, await generateQuestion(session));

      database.sessions[session.id] = session;
      await writeDatabase(database, context);
      return jsonResponse(publicQuestionPayload(session, question));
    }

    if (method === "POST" && path === "/next-question") {
      const { sessionId } = await readJson(req);
      const session = getAuthorizedSession(database, sessionId, user);

      if (session.status === "completed") {
        return jsonResponse(publicSummaryPayload(session));
      }

      if (session.currentQuestion) {
        return jsonResponse(publicQuestionPayload(session, session.currentQuestion));
      }

      const question = markCurrentQuestion(session, await generateQuestion(session));
      database.sessions[session.id] = session;
      await writeDatabase(database, context);
      return jsonResponse(publicQuestionPayload(session, question));
    }

    if (method === "POST" && path === "/evaluate-answer") {
      const { sessionId, answer, elapsedSeconds } = await readJson(req);
      const session = getAuthorizedSession(database, sessionId, user);

      if (!session.currentQuestion) {
        throw new HttpError(400, "There is no active question to evaluate.");
      }

      if (!answer || typeof answer !== "string" || !answer.trim()) {
        throw new HttpError(400, "Answer is required.");
      }

      const evaluation = await evaluateAnswer(session, answer.trim(), Number(elapsedSeconds));
      const entry = recordEvaluation(session, answer.trim(), evaluation, Number(elapsedSeconds));

      if (session.status === "completed") {
        await buildSummary(session);

        if (!session.savedInterviewId) {
          const saved = saveInterview(database, user, session);
          session.savedInterviewId = saved.id;
        }
      }

      database.sessions[session.id] = session;
      await writeDatabase(database, context);

      return jsonResponse({
        sessionId: session.id,
        historyItem: entry,
        isComplete: session.status === "completed",
        summary: session.summary,
        history: session.status === "completed" ? session.history : undefined,
        answeredQuestions: session.history.length,
        totalQuestions: session.totalQuestions
      });
    }

    return jsonResponse({ message: "Not found." }, 404);
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message =
      error instanceof HttpError ? error.message : "Unable to process the request.";
    return jsonResponse({ message, details: status === 500 ? error.message : undefined }, status);
  }
}

export const config = {
  path: [
    "/health",
    "/auth/register",
    "/auth/login",
    "/auth/logout",
    "/me",
    "/interviews",
    "/questions",
    "/questions/:id/answer",
    "/start-interview",
    "/next-question",
    "/evaluate-answer"
  ]
};

async function readDatabase(context) {
  const store = getDatabaseStore(context);
  const stored = await store.get("database", { type: "json" });
  return normalizeDatabase(stored);
}

async function writeDatabase(database, context) {
  const store = getDatabaseStore(context);
  await store.setJSON("database", normalizeDatabase(database));
}

function getDatabaseStore(context) {
  const deployContext = context?.deploy?.context;

  if (deployContext && deployContext !== "production") {
    return getDeployStore(storeName);
  }

  return getStore(storeName, { consistency: "strong" });
}

function normalizeDatabase(database) {
  return {
    users: Array.isArray(database?.users) ? database.users : [],
    tokens: Array.isArray(database?.tokens) ? database.tokens : [],
    interviews: Array.isArray(database?.interviews) ? database.interviews : [],
    questions: Array.isArray(database?.questions) ? database.questions : [],
    sessions:
      database?.sessions && typeof database.sessions === "object" && !Array.isArray(database.sessions)
        ? database.sessions
        : {}
  };
}

async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json"
    }
  });
}

function normalizePath(pathname) {
  const path = pathname.replace(/\/+$/, "");
  return path || "/";
}

function createUser(database, { name, email, password }) {
  const normalizedEmail = normalizeEmail(email);

  if (!name?.trim()) {
    throw new HttpError(400, "Name is required.");
  }

  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    throw new HttpError(400, "A valid email is required.");
  }

  if (!password || password.length < 6) {
    throw new HttpError(400, "Password must be at least 6 characters.");
  }

  if (database.users.some((user) => user.email === normalizedEmail)) {
    throw new HttpError(400, "An account already exists for this email.");
  }

  const { salt, hash } = hashPassword(password);
  const user = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: normalizedEmail,
    role: shouldCreateAdmin(database, normalizedEmail) ? "admin" : "user",
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString()
  };

  database.users.push(user);
  const token = addToken(database, user.id);
  return { user: publicUser(user), token };
}

function authenticateUser(database, { email, password }) {
  const user = database.users.find((item) => item.email === normalizeEmail(email));

  if (!user || !verifyPassword(password || "", user.passwordSalt, user.passwordHash)) {
    throw new HttpError(401, "Invalid email or password.");
  }

  const token = addToken(database, user.id);
  return { user: publicUser(user), token };
}

function requireAuth(req, database) {
  const token = getBearerToken(req);
  const tokenRecord = database.tokens.find((item) => item.token === token);

  if (!tokenRecord) {
    throw new HttpError(401, "Authentication is required.");
  }

  const user = database.users.find((item) => item.id === tokenRecord.userId);

  if (!user) {
    throw new HttpError(401, "Authentication is required.");
  }

  return publicUser(user);
}

function getBearerToken(req) {
  const authorization = req.headers.get("authorization") || "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
}

function deleteToken(database, token) {
  database.tokens = database.tokens.filter((item) => item.token !== token);
}

function listInterviewsForUser(database, user) {
  return database.interviews
    .filter((interview) => interview.userId === user.id)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
}

function listQuestions(database) {
  return database.questions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function createQuestion(database, user, { title, question }) {
  if (!title?.trim()) {
    throw new HttpError(400, "Question title is required.");
  }

  if (!question?.trim()) {
    throw new HttpError(400, "Question details are required.");
  }

  const item = {
    id: crypto.randomUUID(),
    userId: user.id,
    userName: user.name,
    title: title.trim(),
    question: question.trim(),
    answer: "",
    status: "open",
    createdAt: new Date().toISOString(),
    answeredAt: null,
    answeredBy: null
  };

  database.questions.unshift(item);
  return item;
}

function answerQuestion(database, user, questionId, answer) {
  if (user.role !== "admin") {
    throw new HttpError(403, "Admin access is required.");
  }

  if (!answer?.trim()) {
    throw new HttpError(400, "Answer is required.");
  }

  const item = database.questions.find((question) => question.id === questionId);

  if (!item) {
    throw new HttpError(400, "Question not found.");
  }

  item.answer = answer.trim();
  item.status = "answered";
  item.answeredAt = new Date().toISOString();
  item.answeredBy = user.name;
  return item;
}

function getAuthorizedSession(database, sessionId, user) {
  const session = database.sessions?.[sessionId];

  if (!session) {
    throw new HttpError(404, "Interview session not found.");
  }

  if (session.userId !== user.id) {
    throw new HttpError(403, "You do not have access to this interview session.");
  }

  return session;
}

function saveInterview(database, user, session) {
  const existingIndex = database.interviews.findIndex((item) => item.id === session.id);
  const interview = {
    id: session.id,
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    experienceLevel: session.experienceLevel,
    candidateProfile: session.candidateProfile,
    durationMinutes: session.durationMinutes,
    totalQuestions: session.totalQuestions,
    createdAt: session.createdAt,
    completedAt: new Date().toISOString(),
    summary: session.summary,
    history: session.history
  };

  if (existingIndex >= 0) {
    database.interviews[existingIndex] = interview;
  } else {
    database.interviews.unshift(interview);
  }

  return interview;
}

function addToken(database, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  database.tokens.push({
    token,
    userId,
    createdAt: new Date().toISOString()
  });
  return token;
}

function shouldCreateAdmin(database, email) {
  const configuredAdmin = normalizeEmail(readEnv("ADMIN_EMAIL"));
  const hasAdmin = database.users.some((user) => user.role === "admin");
  return Boolean(configuredAdmin && email === configuredAdmin) || !hasAdmin;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 100_000, 64, "sha512").toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, storedHash) {
  if (!salt || !storedHash) return false;

  const hash = crypto.pbkdf2Sync(password, salt, 100_000, 64, "sha512").toString("hex");
  const left = Buffer.from(hash, "hex");
  const right = Buffer.from(storedHash, "hex");

  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function readEnv(name) {
  return globalThis.Netlify?.env?.get?.(name) || process.env[name] || "";
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
