# Architecture

This file records **how** the application is built and **why**. Keep it short and up to date: AI agents read it before every task (it is loaded automatically through `opencode.jsonc`), and so will anyone who reviews your project.

## Provided infrastructure

The starter contains infrastructure only, with no product features.

| Part | Location | Technology |
| --- | --- | --- |
| Frontend | `apps/web` | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Backend | `apps/api` | Node.js, Express 5, TypeScript |
| Unit tests | `apps/*/src/**/*.test.ts(x)` | Vitest, React Testing Library, Supertest |
| End-to-end tests | `e2e/` | Playwright |
| Workspace | root `package.json` | npm workspaces |

### Frontend (`apps/web`)

- `src/main.tsx` renders `src/App.tsx`.
- `src/App.tsx` renders the Movie Explorer movie list and the live, debounced search-by-title input (Stories 1–2).
- `src/api.ts` contains the functions that call the backend.
- Styling uses Tailwind utility classes (`src/index.css` imports Tailwind).

### Backend (`apps/api`)

- `src/server.ts` defines Express routes and exports the `app` (so tests can use it without a network port). It starts listening only when the file is run directly.
- Movie data is isolated behind `src/movies/`:
  - `types.ts` defines the API-facing movie shape.
  - `movieRepository.ts` defines the repository interface and a local catalog implementation.
  - `movieService.ts` provides movie use-case methods used by routes.
- In development Node.js runs the TypeScript file directly (`node --watch`); `npm run build` compiles it to `dist/`.
- In production (`npm start` runs `dist/server.js`) Express also serves the built frontend from `apps/web/dist` (`serveFrontend`). Every non-`/api` GET request gets `index.html`. The port comes from `PORT`, then `API_PORT`, then 3001.

## How the applications communicate

```
Browser ──► Vite dev server (localhost:5173) ──/api/*──► Express (localhost:3001)
```

- The frontend uses relative URLs such as `fetch('/api/version')`.
- In development, the Vite proxy (`apps/web/vite.config.ts`) forwards every `/api/*` request to Express. The browser sees a single origin, so no CORS setup is needed.
- Ports can be changed with the `API_PORT` and `WEB_PORT` environment variables.
- In production there is no Vite: Express serves the frontend and the API from the same origin, so relative `/api` URLs keep working and still no CORS is needed. The whole application deploys as one Node.js web service (build: `npm run build`, start: `npm start`).

## Decisions intentionally left open

These are yours to decide based on your requirements. Choose the simplest option that works, and record the choice below.

- **Data storage** — in memory, a JSON file, browser `localStorage`, or a database.
- **API design** — resources, URLs, request/response shapes, error format.
- **Backend structure** — when and how to split `server.ts` (routers, modules, validation).
- **Frontend structure** — pages, component folders, routing (whether you need a router at all).
- **State management** — React state and props first; add more only if needed.
- **Validation** — hand-written checks or a validation library.
- **Authentication** — only if your requirements really need it.
- **Deployment** — whether and where the application runs outside your computer (one Node.js web service is enough).

## How to document a decision

Add a short entry for every significant decision: new endpoints, data model, storage, dependencies, folder structure. Newest first.

```markdown
### YYYY-MM-DD — Short title

- **Context:** What problem or requirement led to this decision?
- **Decision:** What did you choose?
- **Alternatives:** What else did you consider, and why not?
- **Consequences:** What becomes easier or harder?
```

Also keep the "API endpoints" section up to date.

## API endpoints

| Method | Path | Description | Response |
| --- | --- | --- | --- |
| GET | `/api/version` | API name and version | `200 { name, version }` |
| GET | `/api/movies` | List movies for the browse view. Optional `?search=` returns only movies whose title matches it. | `200 { movies: Movie[] }`, `400 { error }` (invalid `search`), `500 { error }` |

## Decision log

### 2026-12-10 — Live (debounced) search in the movie list

- **Context:** Search-by-title first required submitting a form with Search and Clear buttons. The movie list should now update automatically while the user types, with no buttons.
- **Decision:** `apps/web/src/App.tsx` debounces the search input by 300 ms and passes the trimmed value to the existing `fetchMovies` call (`/api/movies?search=`). An empty input loads the full movie list. Loading, error with retry of the current term, and the no-results message are unchanged, and so is the backend contract.
- **Alternatives:** Sending a request on every keystroke (more requests, more flicker), filtering in the browser (would break the backend boundary and the real error state), or keeping the submit button (does not meet the request).
- **Consequences:** Search feels immediate while one pause in typing costs one request. Results appear about 300 ms after typing stops, so frontend tests wait for the debounce and run slightly slower.

### 2026-12-10 — Server-side title search on `GET /api/movies`

- **Context:** Story 2 requires searching movies by title, with a visible error state when the search request fails and a reset back to the default list. The search therefore has to go through the backend, like the browse list.
- **Decision:** `GET /api/movies` accepts an optional `search` query parameter. `MovieService.listMovies(search?)` filters the repository result by case-insensitive substring match on `title`, after trimming; a missing or blank `search` returns the full catalog. A non-text `search` (for example a repeated `?search=a&search=b`) is rejected with `400 { error }`. The endpoint keeps its `{ movies }` response shape and the results are not paginated.
- **Alternatives:** Filtering in the browser (no request could fail, so the error/retry criterion would not be real, and a remote data source would need different code), or a separate `/api/movies/search` route (same response shape as the list endpoint, so it would only duplicate it).
- **Consequences:** The frontend has one fetch path with an optional search term, and the UI shows real loading, error, no-results and reset states. Search matches only `title`. When a data source with native search (for example TMDB) is added, filtering can move from the service into that repository implementation without changing the HTTP contract.

### 2026-12-09 — Local movie catalog behind repository/service

- **Context:** Story 1 requires a browseable movie list. The data source is not chosen yet, but the app must keep the frontend consuming the backend API and allow a future TMDB integration without frontend changes.
- **Decision:** Added `GET /api/movies` backed by a `MovieRepository`/`MovieService` layer in `apps/api/src/movies/`. The current implementation is `LocalMovieRepository` with realistic sample movie data. The API returns an API-facing `Movie` shape (`id`, `title`, `releaseYear`, `posterUrl`, `overview`, `rating`).
- **Alternatives:** Hard-code movies in the frontend (would break the API boundary and require rework), or integrate TMDB now (requires secrets and external dependency before it is needed).
- **Consequences:** The frontend depends on a stable backend contract, not on the data source. A TMDB repository/provider can be added later by mapping TMDB fields to the same `Movie` shape. The catalog is static for now (no search/details endpoints yet).
