import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  answerQuestion,
  authenticateUser,
  createQuestion,
  createUser,
  deleteToken,
  getUserByToken,
  listInterviewsForUser,
  listQuestions,
  saveInterview
} from "./database.js";
import { buildSummary, evaluateAnswer, generateQuestion } from "./openaiService.js";
import {
  createSession,
  getSession,
  markCurrentQuestion,
  publicQuestionPayload,
  publicSummaryPayload,
  recordEvaluation
} from "./sessionStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({ serveClient = true } = {}) {
  const app = express();
  const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

  app.use(cors({ origin: clientOrigin, allowedHeaders: ["Content-Type", "Authorization"] }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/auth/register", (req, res) => {
    try {
      res.status(201).json(createUser(req.body));
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  });

  app.post("/auth/login", (req, res) => {
    try {
      res.json(authenticateUser(req.body));
    } catch (error) {
      res.status(401).json({ message: error.message });
    }
  });

  app.get("/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.post("/auth/logout", requireAuth, (req, res) => {
    deleteToken(req.authToken);
    res.json({ ok: true });
  });

  app.get("/interviews", requireAuth, (req, res) => {
    res.json({ interviews: listInterviewsForUser(req.user) });
  });

  app.get("/questions", requireAuth, (_req, res) => {
    res.json({ questions: listQuestions() });
  });

  app.post("/questions", requireAuth, (req, res) => {
    try {
      res.status(201).json({ question: createQuestion(req.user, req.body) });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  });

  app.post("/questions/:id/answer", requireAuth, (req, res) => {
    try {
      res.json({ question: answerQuestion(req.user, req.params.id, req.body.answer) });
    } catch (error) {
      const status = error.message.includes("Admin") ? 403 : 400;
      res.status(status).json({ message: error.message });
    }
  });

  app.post("/start-interview", requireAuth, async (req, res) => {
    try {
      const session = createSession({
        userId: req.user.id,
        experienceLevel: req.body.experienceLevel,
        durationMinutes: req.body.durationMinutes,
        candidateProfile: req.body.candidateProfile
      });
      const question = markCurrentQuestion(session, await generateQuestion(session));

      res.json(publicQuestionPayload(session, question));
    } catch (error) {
      res.status(500).json({ message: "Unable to start interview.", details: error.message });
    }
  });

  app.post("/next-question", requireAuth, async (req, res) => {
    try {
      const session = getAuthorizedSession(req, res);
      if (!session) return null;

      if (session.status === "completed") {
        return res.json(publicSummaryPayload(session));
      }

      if (session.currentQuestion) {
        return res.json(publicQuestionPayload(session, session.currentQuestion));
      }

      const question = markCurrentQuestion(session, await generateQuestion(session));
      return res.json(publicQuestionPayload(session, question));
    } catch (error) {
      return res
        .status(500)
        .json({ message: "Unable to get next question.", details: error.message });
    }
  });

  app.post("/evaluate-answer", requireAuth, async (req, res) => {
    try {
      const { answer, elapsedSeconds } = req.body;
      const session = getAuthorizedSession(req, res);
      if (!session) return null;

      if (!session.currentQuestion) {
        return res.status(400).json({ message: "There is no active question to evaluate." });
      }

      if (!answer || typeof answer !== "string" || !answer.trim()) {
        return res.status(400).json({ message: "Answer is required." });
      }

      const evaluation = await evaluateAnswer(session, answer.trim(), Number(elapsedSeconds));
      const entry = recordEvaluation(session, answer.trim(), evaluation, Number(elapsedSeconds));

      if (session.status === "completed") {
        await buildSummary(session);

        if (!session.savedInterviewId) {
          const saved = saveInterview(req.user, session);
          session.savedInterviewId = saved.id;
        }
      }

      return res.json({
        sessionId: session.id,
        historyItem: entry,
        isComplete: session.status === "completed",
        summary: session.summary,
        history: session.status === "completed" ? session.history : undefined,
        answeredQuestions: session.history.length,
        totalQuestions: session.totalQuestions
      });
    } catch (error) {
      return res
        .status(500)
        .json({ message: "Unable to evaluate answer.", details: error.message });
    }
  });

  if (serveClient) {
    const distPath = path.resolve(__dirname, "../dist");

    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  return app;
}

function requireAuth(req, res, next) {
  const token = readBearerToken(req);
  const user = getUserByToken(token);

  if (!user) {
    return res.status(401).json({ message: "Please login to continue." });
  }

  req.user = user;
  req.authToken = token;
  return next();
}

function getAuthorizedSession(req, res) {
  const session = getSession(req.body.sessionId);

  if (!session) {
    res.status(404).json({ message: "Interview session not found." });
    return null;
  }

  if (session.userId !== req.user.id) {
    res.status(403).json({ message: "You do not have access to this interview." });
    return null;
  }

  return session;
}

function readBearerToken(req) {
  const header = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] || "";
}
