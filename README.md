# MovieNote

A full-stack MovieNote for browsing popular movies, searching by title, viewing details, keeping a Watchlist and remembering what you have watched. Guests use browser storage; registered users get private, PostgreSQL-backed accounts with bcrypt password hashes and HttpOnly cookie sessions. Guest libraries are imported on sign up/sign in. Movie data comes from [The Movie Database (TMDB)](https://developer.themoviedb.org/docs) through the Express backend; the browser never sees the TMDB credentials.

The project uses an AI-ready React + Express starter with tests and a configured OpenCode environment: requirements → plan → code → checks → deploy.

## The guide

Follow the steps in order. Every step ends with a concrete result you can check.

Step 2 is about the product: do it in any AI chat. **From Step 3 on, work in OpenCode** inside your repository: the agent reads your requirements and planned feature, explains the trade-offs and records decisions in your files.

| Step | What you do | Result |
| --- | --- | --- |
| [1. Setup](docs/guide/01-setup.md) | Create your repo, run the app, connect OpenCode | App runs, tests pass, the agent answers |
| [2. Idea and scope](docs/guide/02-idea-and-scope.md) | Pick a unique idea, a small MVP and the next feature (any AI chat) | Brief, `docs/glossary.md`, `docs/features/`, `data/seed.json` |
| [3. Data, key decisions and hosting](docs/guide/03-data-and-hosting.md) | Decide storage, key decisions and hosting; connect the database | Decisions in `docs/architecture.md`, `.env` |
| [4. Requirements](docs/guide/04-requirements.md) | Turn the brief into testable requirements with the agent | Complete `docs/requirements.md` |
| [5. Architecture](docs/guide/05-architecture.md) | Agree on data model, code structure and libraries with an architect agent | `docs/architecture/` folder, `architect` agent |
| [6. Build the MVP](docs/guide/06-build-the-mvp.md) | Plan → implement → verify, one story at a time | Working MVP, green checks, commits |
| [7. Add a feature](docs/guide/07-add-a-feature.md) *(optional)* | Add one substantial feature with the full AI workflow | Feature merged with tests and updated docs |
| [8. Deploy](docs/guide/08-deploy.md) *(optional)* | Put the app online for free | Public URL |
| [9. Portfolio](docs/guide/09-portfolio.md) | Make the repo describe **your** app, remove this guide | Portfolio-ready repository |

## Quick start

Requires Git, Node.js 22.18+, a TMDB account and PostgreSQL (only for accounts).

```bash
npm install
cp .env.example .env   # add TMDB_ACCESS_TOKEN or TMDB_API_KEY; add DATABASE_URL for accounts
npm run dev            # API on http://localhost:3001, frontend on http://localhost:5173
npm run test           # unit tests
npm run verify         # lint + typecheck + tests + build
```

TMDB credentials: create them at https://www.themoviedb.org/settings/api and read [Configure TMDB](docs/development.md#configure-tmdb). For account routes, set `DATABASE_URL`; migrations run on API start. Without credentials the app still starts in guest mode, but the movie list shows an error with a retry button and account routes return `503`.

Details: [docs/development.md](docs/development.md).

## What is inside

```
apps/web/        React 19 + Vite + Tailwind CSS frontend
apps/api/        Express 5 backend: TMDB repository/service behind /api/movies
e2e/             Playwright end-to-end tests with a local TMDB fixture
docs/            requirements.md, architecture.md, glossary.md, development.md, guide/, demo/ (webinar notes)
.opencode/       AI agents (analyst; subagents frontend, backend, reviewer) and commands (/plan-feature, /implement, /verify)
AGENTS.md        rules for AI agents
opencode.jsonc   OpenCode configuration and permissions
.env.example     TMDB configuration names and fake/empty values
```

React · Vite · Tailwind CSS · TypeScript · Node.js · Express · Vitest · React Testing Library · Supertest · Playwright · ESLint
