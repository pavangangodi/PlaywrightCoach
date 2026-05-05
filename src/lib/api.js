const TOKEN_KEY = "playwrightInterviewCoach.authToken";

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = {
    "Content-Type": "application/json"
  };

  const token = getAuthToken();
  if (auth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Request failed.");
  }

  return data;
}

export function registerUser(payload) {
  return request("/auth/register", { method: "POST", body: payload, auth: false });
}

export function loginUser(payload) {
  return request("/auth/login", { method: "POST", body: payload, auth: false });
}

export function logoutUser() {
  return request("/auth/logout", { method: "POST" });
}

export function getMe() {
  return request("/me");
}

export function startInterview(payload) {
  return request("/start-interview", { method: "POST", body: payload });
}

export function nextQuestion(sessionId) {
  return request("/next-question", { method: "POST", body: { sessionId } });
}

export function evaluateAnswer({ sessionId, answer, elapsedSeconds }) {
  return request("/evaluate-answer", {
    method: "POST",
    body: { sessionId, answer, elapsedSeconds }
  });
}

export function listInterviews() {
  return request("/interviews");
}

export function listQuestions() {
  return request("/questions");
}

export function createQuestion(payload) {
  return request("/questions", { method: "POST", body: payload });
}

export function answerQuestion(questionId, answer) {
  return request(`/questions/${questionId}/answer`, { method: "POST", body: { answer } });
}
