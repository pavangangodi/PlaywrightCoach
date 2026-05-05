# Playwright Interview Coach

A full-stack React + Express app that simulates a Playwright interview with an AI interviewer acting as a strict but fair senior Playwright Test Architect.

## Tech Stack

- Frontend: React with Vite
- Backend: Node.js with Express
- AI: OpenAI Chat Completions API
- Styling: Tailwind CSS

## Folder Structure

```text
Playwright Interview Coach/
  server/
    app.js
    database.js
    dev.js
    index.js
    openaiService.js
    sessionStore.js
    data/
  src/
    components/
    lib/
    App.jsx
    index.css
    main.jsx
  .env
  .env.example
  package.json
  vite.config.js
  tailwind.config.js
```

## Setup

```powershell
npm.cmd install
npm.cmd run dev
```

Open the app at:

```text
http://localhost:5173
```

## Environment Variables

The project includes a local `.env` file with placeholders.

```env
PORT=5000
DEV_PORT=5173
CLIENT_ORIGIN=http://localhost:5173
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
TOTAL_QUESTIONS=10
QUESTION_TIME_LIMIT_SECONDS=120
ADMIN_EMAIL=
```

Add your OpenAI key to `OPENAI_API_KEY` to enable live AI questions and evaluation. If the key is empty, the app still runs with a deterministic local fallback so you can test the full flow.

`npm.cmd run dev` builds the React app and starts a full-stack local server on `DEV_PORT` with the React app and Express endpoints on the same origin. `npm.cmd run preview` builds the app and serves the production bundle from `PORT`.

The first registered user becomes an admin automatically. You can also set `ADMIN_EMAIL` before registration so that email becomes admin.

Local app data is stored in `server/data/database.json` and is ignored by git.

## API Endpoints

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /me`
- `POST /start-interview`
- `POST /next-question`
- `POST /evaluate-answer`
- `GET /interviews`
- `GET /questions`
- `POST /questions`
- `POST /questions/:id/answer`

Active interview state is maintained in memory by the Express server. Completed interview history, users, login tokens, and Q&A entries are stored locally in `server/data/database.json`.
