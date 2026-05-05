import OpenAI from "openai";
import { categories, getDifficulty, getNextCategory, SYSTEM_PROMPT } from "./sessionStore.js";

const model = readEnv("OPENAI_MODEL") || "gpt-4o-mini";
const apiKey = readEnv("OPENAI_API_KEY");
const client = apiKey
  ? new OpenAI({ apiKey })
  : null;

const fallbackQuestions = [
  {
    category: "Playwright Basics",
    difficulty: "Foundational",
    question:
      "To start, can you walk me through what Playwright is and why a test team might choose it over an older browser automation tool?",
    focusArea: "Core Playwright value",
    expectedSignals: [
      "Cross-browser automation",
      "Auto-waiting",
      "Reliable modern test runner",
      "Isolation through browser contexts"
    ]
  },
  {
    category: "Locators & Selectors",
    difficulty: "Foundational",
    question:
      "When you write locators, how do you decide between getByRole, getByText, CSS selectors, and test ids?",
    focusArea: "Locator strategy",
    expectedSignals: [
      "Prefer user-facing locators",
      "Accessibility roles improve resilience",
      "CSS is useful but can be brittle",
      "Test ids are good for stable app-owned contracts"
    ]
  },
  {
    category: "Fixtures & Architecture",
    difficulty: "Foundational",
    question:
      "Can you walk me through how you would use Playwright fixtures to avoid repeating login steps across a test suite?",
    focusArea: "Reusable setup",
    expectedSignals: [
      "Fixtures prepare reusable state",
      "Can create authenticated page or context",
      "Separate test data and setup concerns",
      "Avoid repeated login steps in every test"
    ]
  },
  {
    category: "API Testing",
    difficulty: "Intermediate",
    question:
      "Let's say you need reliable test data quickly. How would you combine API setup with a Playwright UI test?",
    focusArea: "Hybrid API and UI flow",
    expectedSignals: [
      "Use API to create data faster",
      "Validate backend side effects",
      "Reduce flaky UI setup",
      "Clean up test data through API"
    ]
  },
  {
    category: "Debugging & Failures",
    difficulty: "Intermediate",
    question:
      "A Playwright test passes locally but fails in CI because an element is not visible. Can you walk me through how you would debug it?",
    focusArea: "Failure investigation",
    expectedSignals: [
      "Use trace viewer",
      "Review screenshots and videos",
      "Check timing and viewport differences",
      "Avoid arbitrary sleeps",
      "Inspect network and environment differences"
    ]
  },
  {
    category: "CI/CD Integration",
    difficulty: "Intermediate",
    question:
      "What would you do to make Playwright test execution in CI fast, but still trustworthy?",
    focusArea: "CI strategy",
    expectedSignals: [
      "Parallelization and sharding",
      "Project matrix only where useful",
      "Retries used carefully",
      "Artifacts on failure",
      "Smoke versus full regression split"
    ]
  },
  {
    category: "Real-time Scenarios",
    difficulty: "Intermediate",
    question:
      "Imagine you are testing a chat app with live messages. How would you verify the real-time behavior without making the test flaky?",
    focusArea: "Real-time testing",
    expectedSignals: [
      "Use multiple contexts or users",
      "Wait for deterministic UI or websocket effects",
      "Seed test data",
      "Avoid fixed delays",
      "Assert observable state changes"
    ]
  },
  {
    category: "Fixtures & Architecture",
    difficulty: "Advanced",
    question:
      "You join a team with 2,000 Playwright tests and growing flakiness. What would you focus on in your first month?",
    focusArea: "Framework architecture",
    expectedSignals: [
      "Stabilize locator strategy",
      "Improve fixtures and page objects/components",
      "Trace flaky categories",
      "Control test data",
      "CI observability and quarantine policy"
    ]
  },
  {
    category: "API Testing",
    difficulty: "Advanced",
    question:
      "How would you prove that UI permissions and backend authorization are aligned across different user roles?",
    focusArea: "Permission coverage",
    expectedSignals: [
      "Create role matrix",
      "Use API checks for backend enforcement",
      "Use UI assertions for visible actions",
      "Negative tests",
      "Reusable authenticated contexts"
    ]
  },
  {
    category: "Debugging & Failures",
    difficulty: "Advanced",
    question:
      "A suite fails intermittently only when tests run in parallel. What root causes would you suspect, and how would you prove them?",
    focusArea: "Parallelism failures",
    expectedSignals: [
      "Shared state collisions",
      "Non-isolated accounts or data",
      "Order dependency",
      "Resource contention",
      "Use worker-scoped fixtures and unique test data"
    ]
  }
];

export async function generateQuestion(session) {
  const nextNumber = session.questionNumber + 1;
  const fallback = fallbackQuestions[(nextNumber - 1) % fallbackQuestions.length];
  const targetCategory = getNextCategory(session);
  const difficulty = getDifficulty(nextNumber, session);

  if (!client) {
    return {
      ...fallback,
      category: targetCategory || fallback.category,
      difficulty
    };
  }

  const lastThree = session.history.slice(-3).map((item) => ({
    question: item.question.question,
    category: item.question.category,
    answer: item.answer,
    score: item.evaluation.score,
    weakness: item.evaluation.weaknesses?.[0] || null
  }));

  const payload = await chatJson(
    [
      {
        role: "system",
        content: SYSTEM_PROMPT
      },
      {
        role: "user",
        content: JSON.stringify({
          task: "Create the next Playwright interview question.",
          rules: [
            "Ask exactly one question.",
            "Write it like a real interviewer speaking to the candidate, not like a quiz generator.",
            "Do not use numbered questions or bullet points.",
            "Prefer natural phrasing such as 'Can you walk me through...' or 'What would you do if...'.",
            "Make it realistic for a Playwright automation interview.",
            "Do not ask for the candidate introduction again; the warm-up conversation already happened.",
            "Use the candidate profile to tailor scenarios, seniority, and examples when useful.",
            "Increase difficulty gradually.",
            "If the last answer was weak, ask a challenging follow-up in the same category.",
            "Return JSON only."
          ],
          categories,
          targetCategory,
          difficulty,
          experienceLevel: session.experienceLevel,
          candidateProfile: session.candidateProfile,
          durationMinutes: session.durationMinutes,
          questionNumber: nextNumber,
          totalQuestions: session.totalQuestions,
          recentHistory: lastThree,
          schema: {
            category: "string",
            difficulty: "string",
            question: "string",
            focusArea: "string",
            expectedSignals: ["string"]
          }
        })
      }
    ],
    fallback
  );

  return normalizeQuestion(payload, fallback, targetCategory, difficulty);
}

export async function evaluateAnswer(session, answer, elapsedSeconds) {
  const question = session.currentQuestion;
  const fallback = evaluateLocally(question, answer, elapsedSeconds);

  if (!client) {
    return fallback;
  }

  const payload = await chatJson(
    [
      {
        role: "system",
        content: SYSTEM_PROMPT
      },
      {
        role: "user",
        content: JSON.stringify({
          task: "Evaluate the candidate answer for a Playwright interview.",
          instructions: [
            "Be strict but fair.",
            "Score from 0 to 10.",
            "Do not flatter weak answers.",
            "Give a correct answer that an experienced Playwright engineer would accept.",
            "Return JSON only."
          ],
          question,
          answer,
          elapsedSeconds,
          schema: {
            score: "number from 0 to 10",
            feedback: "string",
            correctAnswer: "string",
            improvementSuggestions: ["string"],
            strengths: ["string"],
            weaknesses: ["string"]
          }
        })
      }
    ],
    fallback
  );

  return normalizeEvaluation(payload, fallback);
}

export async function buildSummary(session) {
  const fallback = buildLocalSummary(session);

  if (!client) {
    session.summary = fallback;
    return fallback;
  }

  const payload = await chatJson(
    [
      {
        role: "system",
        content: SYSTEM_PROMPT
      },
      {
        role: "user",
        content: JSON.stringify({
          task: "Create a final interview summary for this Playwright candidate.",
          instructions: [
            "Be concise and practical.",
            "Call out strengths and weaknesses.",
            "Recommend what to study next.",
            "Return JSON only."
          ],
          history: session.history.map((item) => ({
            question: item.question.question,
            category: item.question.category,
            score: item.evaluation.score,
            answer: item.answer,
            feedback: item.evaluation.feedback,
            weaknesses: item.evaluation.weaknesses
          })),
          candidateProfile: session.candidateProfile,
          experienceLevel: session.experienceLevel,
          schema: {
            overallScore: "number from 0 to 10",
            verdict: "string",
            strengths: ["string"],
            weaknesses: ["string"],
            recommendedPlan: ["string"],
            categoryScores: [{ category: "string", score: "number" }]
          }
        })
      }
    ],
    fallback
  );

  session.summary = normalizeSummary(payload, fallback);
  return session.summary;
}

async function chatJson(messages, fallback) {
  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.65,
      response_format: { type: "json_object" },
      messages
    });

    const content = completion.choices?.[0]?.message?.content;
    return JSON.parse(content);
  } catch (error) {
    console.warn("OpenAI request failed. Falling back to local interview logic.", error.message);
    return fallback;
  }
}

function normalizeQuestion(payload, fallback, targetCategory, difficulty) {
  return {
    category: safeString(payload.category, targetCategory || fallback.category),
    difficulty: safeString(payload.difficulty, difficulty || fallback.difficulty),
    question: safeString(payload.question, fallback.question),
    focusArea: safeString(payload.focusArea, fallback.focusArea),
    expectedSignals: safeArray(payload.expectedSignals, fallback.expectedSignals)
  };
}

function normalizeEvaluation(payload, fallback) {
  const score = Number(payload.score);

  return {
    score: Number.isFinite(score) ? Math.max(0, Math.min(10, Math.round(score))) : fallback.score,
    feedback: safeString(payload.feedback, fallback.feedback),
    correctAnswer: safeString(payload.correctAnswer, fallback.correctAnswer),
    improvementSuggestions: safeArray(
      payload.improvementSuggestions,
      fallback.improvementSuggestions
    ),
    strengths: safeArray(payload.strengths, fallback.strengths),
    weaknesses: safeArray(payload.weaknesses, fallback.weaknesses)
  };
}

function normalizeSummary(payload, fallback) {
  const overallScore = Number(payload.overallScore);

  return {
    overallScore: Number.isFinite(overallScore)
      ? Math.max(0, Math.min(10, Number(overallScore.toFixed(1))))
      : fallback.overallScore,
    verdict: safeString(payload.verdict, fallback.verdict),
    strengths: safeArray(payload.strengths, fallback.strengths),
    weaknesses: safeArray(payload.weaknesses, fallback.weaknesses),
    recommendedPlan: safeArray(payload.recommendedPlan, fallback.recommendedPlan),
    categoryScores: Array.isArray(payload.categoryScores)
      ? payload.categoryScores
      : fallback.categoryScores
  };
}

function evaluateLocally(question, answer, elapsedSeconds) {
  const normalized = answer.toLowerCase();
  const expectedSignals = question.expectedSignals || [];
  const matchedSignals = expectedSignals.filter((signal) =>
    signal
      .toLowerCase()
      .split(/\W+/)
      .filter(Boolean)
      .some((word) => word.length > 4 && normalized.includes(word))
  );
  const wordCount = answer.trim().split(/\s+/).filter(Boolean).length;
  const depthScore = Math.min(4, Math.floor(wordCount / 18));
  const signalScore = Math.min(5, matchedSignals.length * 1.5);
  const timePenalty = elapsedSeconds && elapsedSeconds > question.timeLimitSeconds ? 1 : 0;
  const score = Math.max(0, Math.min(10, Math.round(1 + depthScore + signalScore - timePenalty)));

  return {
    score,
    feedback:
      score >= 8
        ? "Strong answer. You covered the core engineering concerns and connected them to practical Playwright usage."
        : score >= 5
          ? "Partially correct. The answer has useful points, but it needs more Playwright-specific depth and clearer tradeoffs."
          : "Weak answer. It misses important Playwright concepts and does not yet sound like production test architecture experience.",
    correctAnswer: `A strong answer should mention ${expectedSignals
      .slice(0, 4)
      .join(", ")} and explain why those choices reduce flakiness, improve maintainability, or speed up feedback.`,
    improvementSuggestions: [
      "Use Playwright-specific terms instead of generic automation wording.",
      "Explain the tradeoff behind each choice.",
      "Give a short real project example with setup, action, assertion, and failure handling."
    ],
    strengths: matchedSignals.length
      ? [`Mentioned ${matchedSignals.slice(0, 2).join(" and ")}.`]
      : ["Attempted to answer the question directly."],
    weaknesses:
      matchedSignals.length >= 2
        ? ["Needs sharper examples and clearer architecture reasoning."]
        : ["Missed several expected signals for this topic."]
  };
}

function buildLocalSummary(session) {
  const scores = session.history.map((item) => item.evaluation.score);
  const average = scores.length
    ? Number((scores.reduce((total, score) => total + score, 0) / scores.length).toFixed(1))
    : 0;

  const grouped = categories.map((category) => {
    const items = session.history.filter((item) => item.question.category === category);
    const score = items.length
      ? Number(
          (
            items.reduce((total, item) => total + item.evaluation.score, 0) / items.length
          ).toFixed(1)
        )
      : 0;

    return { category, score };
  });

  const weakest = [...grouped].filter((item) => item.score > 0).sort((a, b) => a.score - b.score)[0];

  return {
    overallScore: average,
    verdict:
      average >= 8
        ? "Ready for senior Playwright interview rounds."
        : average >= 6
          ? "Good foundation, but more scenario depth is needed."
          : "Needs focused preparation before a strict Playwright architecture interview.",
    strengths: [
      "Completed the interview flow.",
      average >= 7 ? "Showed solid Playwright awareness." : "Has starting points to build on."
    ],
    weaknesses: weakest
      ? [`Lowest scoring area: ${weakest.category}.`, "Answers need more production examples."]
      : ["Not enough evaluated answers to identify weak areas."],
    recommendedPlan: [
      "Practice locator strategy with accessibility-first selectors.",
      "Build examples using fixtures, authenticated storage state, API setup, and trace debugging.",
      "Prepare two real-world stories about flaky tests and CI optimization."
    ],
    categoryScores: grouped
  };
}

function safeString(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function safeArray(value, fallback) {
  return Array.isArray(value) && value.length ? value.filter(Boolean).map(String) : fallback;
}

function readEnv(name) {
  return globalThis.Netlify?.env?.get?.(name) || process.env[name] || "";
}
