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
- `src/App.tsx` renders the Movie Explorer movie list, the live debounced search-by-title input (Stories 1–2), the movie details view (Story 3), and the Watchlist/Watched views and actions (Stories 4–5).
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

- **Data storage** — in memory, a JSON file, browser `localStorage`, or a database. (Watchlist and Watched list use browser `localStorage`; movie catalog remains local server data.)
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
| GET | `/api/movies/:id` | Load details for one movie by numeric id. | `200 { movie: Movie }`, `400 { error }` (invalid id), `404 { error }` (not found), `500 { error }` |

## Decision log

### 2026-12-10 — Watched list stored in browser localStorage with Watchlist exclusion

- **Context:** Story 5 requires marking a movie from the Watchlist as watched, saving the watched date automatically, showing a Watched list (poster/title/release year/date watched), allowing removal, persisting after reload, and ensuring a movie is not in both lists.
- **Decision:** Store Watched entries in browser `localStorage` (`movie-explorer.watched`) as `{ movieId, watchedAt, movie }` records. "Mark as watched" is available for Watchlist items (Watchlist view and details when in Watchlist); it sets `watchedAt` to the current ISO timestamp, removes the movie from Watchlist, and adds/keeps it in Watched. The UI also prevents adding a watched movie back to the Watchlist.
- **Alternatives:** Server-side persistence (not needed for single-device MVP), storing only IDs (would require extra lookup/render logic), or allowing duplicates across lists (explicitly forbidden by requirements).
- **Consequences:** Watched history persists per browser/device and is rendered immediately from stored movie snapshots. Mutual exclusion is enforced in UI handlers/storage helpers; if backend persistence is added later, the same rule must be enforced server-side too.

### 2026-12-10 — Watchlist stored in browser localStorage

- **Context:** Story 4 requires adding/removing movies to a Watchlist, clearly indicating Watchlist state, and persisting the Watchlist after page reload. The same browser/device is treated as one user and no accounts are in scope.
- **Decision:** Store Watchlist entries in browser `localStorage` (`movie-explorer.watchlist`) as `{ movieId, addedAt, movie }` records. The frontend loads/saves this list locally; no backend endpoints were added. The UI exposes add/remove actions on movie cards and in movie details, an "In Watchlist" indicator, and a Watchlist view with an empty state.
- **Alternatives:** Server-side persistence (unnecessary without accounts and adds storage/API complexity), storing only movie IDs (would require refetching every Watchlist movie and make the list less resilient), or using IndexedDB (more complexity than needed for a small list).
- **Consequences:** Watchlist persists across reloads on the same browser/device but not across devices. Storing a movie snapshot makes Watchlist rendering immediate and keeps the feature independent of search/list state; it also gives Story 5 a clear place to enforce "not in both lists" when Watched is implemented.

### 2026-12-10 — Movie details endpoint and in-place details view

- **Context:** Story 3 requires opening a selected movie's details, showing loading/error states, and allowing retry or returning to the list. The app had only the movie list endpoint and no UI for a selected movie.
- **Decision:** Added `GET /api/movies/:id` backed by `MovieService.getMovieById`/`MovieRepository.getMovieById`. The endpoint validates numeric ids, returns `404` for unknown movies, and returns the same `Movie` shape as the list in `{ movie }`. On the frontend, selecting a movie card opens an in-place details view in `App.tsx` (no router added) that fetches details from the API, shows loading/error states, supports retry, and provides a "Back to movies" action. Missing overview/rating render as "No overview available." / "Not rated".
- **Alternatives:** A client-side details panel using only list data (would not satisfy real loading/error/retry for details and would not scale to a remote data source), or adding a router (unnecessary for the current single-view MVP).
- **Consequences:** The backend contract now supports fetching one movie for future Watchlist/Watched views. The UI stays simple, but `App.tsx` holds more state; if more views are added, splitting into components/pages will be worthwhile.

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
