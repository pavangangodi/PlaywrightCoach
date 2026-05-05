const ACTIVE_KEY = "playwrightInterviewCoach.activeSession";
const HISTORY_KEY = "playwrightInterviewCoach.history";

export function loadActiveSession() {
  try {
    return JSON.parse(localStorage.getItem(ACTIVE_KEY));
  } catch {
    return null;
  }
}

export function saveActiveSession(session) {
  localStorage.setItem(ACTIVE_KEY, JSON.stringify(session));
}

export function clearActiveSession() {
  localStorage.removeItem(ACTIVE_KEY);
}

export function saveCompletedSession(session) {
  const history = loadCompletedSessions();
  const next = [
    {
      ...session,
      completedAt: new Date().toISOString()
    },
    ...history
  ].slice(0, 8);

  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export function loadCompletedSessions() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}
