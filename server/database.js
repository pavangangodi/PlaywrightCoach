import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDirectory = path.resolve(__dirname, "data");
const databasePath = path.join(dataDirectory, "database.json");

const initialDatabase = {
  users: [],
  tokens: [],
  interviews: [],
  questions: []
};

function ensureDatabase() {
  if (!fs.existsSync(dataDirectory)) {
    fs.mkdirSync(dataDirectory, { recursive: true });
  }

  if (!fs.existsSync(databasePath)) {
    writeDatabase(initialDatabase);
  }
}

export function readDatabase() {
  ensureDatabase();

  try {
    const parsed = JSON.parse(fs.readFileSync(databasePath, "utf-8"));
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
      interviews: Array.isArray(parsed.interviews) ? parsed.interviews : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : []
    };
  } catch {
    writeDatabase(initialDatabase);
    return { ...initialDatabase };
  }
}

export function writeDatabase(database) {
  if (!fs.existsSync(dataDirectory)) {
    fs.mkdirSync(dataDirectory, { recursive: true });
  }

  fs.writeFileSync(databasePath, `${JSON.stringify(database, null, 2)}\n`, "utf-8");
}

export function createUser({ name, email, password }) {
  const database = readDatabase();
  const normalizedEmail = normalizeEmail(email);

  if (!name?.trim()) {
    throw new Error("Name is required.");
  }

  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    throw new Error("A valid email is required.");
  }

  if (!password || password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  if (database.users.some((user) => user.email === normalizedEmail)) {
    throw new Error("An account already exists for this email.");
  }

  const { salt, hash } = hashPassword(password);
  const role = shouldCreateAdmin(database, normalizedEmail) ? "admin" : "user";
  const user = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: normalizedEmail,
    role,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString()
  };

  database.users.push(user);
  const token = addToken(database, user.id);
  writeDatabase(database);

  return { user: publicUser(user), token };
}

export function authenticateUser({ email, password }) {
  const database = readDatabase();
  const user = database.users.find((item) => item.email === normalizeEmail(email));

  if (!user || !verifyPassword(password || "", user.passwordSalt, user.passwordHash)) {
    throw new Error("Invalid email or password.");
  }

  const token = addToken(database, user.id);
  writeDatabase(database);

  return { user: publicUser(user), token };
}

export function getUserByToken(token) {
  if (!token) return null;

  const database = readDatabase();
  const tokenRecord = database.tokens.find((item) => item.token === token);

  if (!tokenRecord) return null;

  const user = database.users.find((item) => item.id === tokenRecord.userId);
  return user ? publicUser(user) : null;
}

export function deleteToken(token) {
  const database = readDatabase();
  database.tokens = database.tokens.filter((item) => item.token !== token);
  writeDatabase(database);
}

export function saveInterview(user, session) {
  const database = readDatabase();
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

  writeDatabase(database);
  return interview;
}

export function listInterviewsForUser(user) {
  const database = readDatabase();
  return database.interviews
    .filter((interview) => interview.userId === user.id)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
}

export function listQuestions() {
  const database = readDatabase();
  return database.questions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function createQuestion(user, { title, question }) {
  if (!title?.trim()) {
    throw new Error("Question title is required.");
  }

  if (!question?.trim()) {
    throw new Error("Question details are required.");
  }

  const database = readDatabase();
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
  writeDatabase(database);
  return item;
}

export function answerQuestion(user, questionId, answer) {
  if (user.role !== "admin") {
    throw new Error("Admin access is required.");
  }

  if (!answer?.trim()) {
    throw new Error("Answer is required.");
  }

  const database = readDatabase();
  const item = database.questions.find((question) => question.id === questionId);

  if (!item) {
    throw new Error("Question not found.");
  }

  item.answer = answer.trim();
  item.status = "answered";
  item.answeredAt = new Date().toISOString();
  item.answeredBy = user.name;
  writeDatabase(database);

  return item;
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
  const configuredAdmin = normalizeEmail(process.env.ADMIN_EMAIL || "");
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
