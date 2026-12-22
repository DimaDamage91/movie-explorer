# Architecture

This file records **how** the application is built and **why**. Keep it short and up to date: AI agents read it before every task (it is loaded automatically through `opencode.jsonc`), and so will anyone who reviews your project.

## Provided infrastructure

The repository contains a complete MovieNote: a React frontend, an Express API that loads movie data from TMDB, PostgreSQL-backed accounts and libraries, and automated tests.

| Part | Location | Technology |
| --- | --- | --- |
| Frontend | `apps/web` | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Backend | `apps/api` | Node.js, Express 5, TypeScript |
| Unit tests | `apps/*/src/**/*.test.ts(x)` | Vitest, React Testing Library, Supertest |
| End-to-end tests | `e2e/` | Playwright |
| Workspace | root `package.json` | npm workspaces |

### Frontend (`apps/web`)

- `src/main.tsx` renders `src/App.tsx`.
- `src/App.tsx` renders the MovieNote movie list with TMDB pagination, the live debounced search-by-title input (Stories 1–2), and catalog filters (genre, inclusive year range, searchable origin country, inclusive rating range) sent to the backend. Genre/year/country options are loaded from backend metadata endpoints (not derived from the loaded page); sorting stays client-side over the returned page. It also renders the movie details view (Story 3) and the Watchlist/Watched views and actions (Stories 4–5), plus a random Discover hero shown only on Home and the compact fixed bottom navigation (Home, Movies, Animation, Series, Library). The Filters panel is collapsed by default at every width and opens from the always-available Filters button; desktop keeps the original header tabs and a Content type select inside that panel. The layout is a sticky streaming-style header, a compact filter bar, a Home-only featured-movie hero, shared poster cards and a cinematic details view. Cards use a two-column grid on phones, a roomier three-column grid on tablets (`md`), and the original three/four-column grids from `lg`/`xl` upwards; the tablet bottom navigation becomes a centered floating bar. Movie cards show genres, runtime and production countries; the details view also shows director, cast and a trailer player, and the Home/details heroes can play muted trailer backgrounds.
- `src/api.ts` contains the functions that call the backend and the API-facing `Movie`/`MoviePage` types.
- `src/auth.ts` and `src/library.ts` contain the API clients for accounts, personal libraries and viewing history. `src/AuthPage.tsx` is the Sign Up/Sign In view with the four registration fields. `authStatus` starts as `checking`, then either restores a session from `/api/auth/me` with an HttpOnly cookie or remains a guest with an empty library. Signed-in users load Watchlist/Watched from `GET /api/library` and all library writes call `/api/library/...`; guests have no library storage and see a log-in-or-register prompt when they try a Watchlist/Watched action. Registration and sign-in do not import anything.
- The header and favicon use a minimal camera mark on the existing orange tile. In the Library, Movies/Watchlist/Watched render as a three-column grid so all three tabs are visible without horizontal scrolling at every width; movie cards themselves are unchanged.
- Styling uses Tailwind utility classes (`src/index.css` imports Tailwind). Colours come from design tokens declared in the `@theme` block of `src/index.css` (graphite backgrounds, card surface, orange accent, ink/muted text, border). Components use generated utilities such as `bg-graphite`, `bg-card`, `text-accent` and `border-line`, so the whole palette can be changed in one place.

### Backend (`apps/api`)

- `src/server.ts` defines Express routes and exports the `app` (so tests can use it without a network port). It starts listening only when the file is run directly. It mounts the auth/library route modules before the movie routes and runs idempotent migrations at startup when `DATABASE_URL` is set.
- Accounts and personal libraries live in PostgreSQL behind two testable modules:
  - `src/db.ts` creates the `pg` pool, loads env and runs the sorted SQL files in `apps/api/db/migrations/`. `npm run db:migrate` runs them explicitly; startup runs them too.
  - `src/auth/` contains validation/service logic, bcrypt password hashing, opaque 32-byte session tokens (only their SHA-256 hashes are stored), cookie parsing/middleware and PostgreSQL/in-memory stores. The in-memory adapter is selected only by `AUTH_STORE=memory` outside production for automated tests.
  - `src/library/` contains user-scoped service logic, strict request validation and PostgreSQL/in-memory stores. All writes use the authenticated user's ID from the session; requests cannot specify another user.
- Movie data is isolated behind `src/movies/`:
  - `types.ts` defines the API-facing movie shape and pagination types.
  - `movieRepository.ts` defines the repository interface.
  - `tmdbMovieRepository.ts` is the TMDB implementation of that interface: popular/discover catalog requests (including Discover-backed catalog filtering), TV popular/search, title search, movie/TV details, genre/year/country metadata, image URLs, mapping and error handling.
  - `movieService.ts` provides movie use-case methods used by routes, forwards catalog categories, media types and filter params to the repository, and creates the TMDB repository from environment variables.
- `src/env.ts` loads `.env` from the repository root (and `apps/api/.env` if present) with Node's built-in `process.loadEnvFile`. Real environment variables are not overwritten, so CI and hosting configuration win.
- TMDB credentials and optional overrides come from `TMDB_ACCESS_TOKEN` (v4 bearer token, preferred), `TMDB_API_KEY` (v3 API key), `TMDB_BASE_URL`, `TMDB_IMAGE_BASE_URL` and `TMDB_LANGUAGE`. They are never sent to the browser.
- In development Node.js runs the TypeScript file directly (`node --watch`); `npm run build` compiles it to `dist/`.
- In production (`npm start` runs `dist/server.js`) Express also serves the built frontend from `apps/web/dist` (`serveFrontend`). Every non-`/api` GET request gets `index.html`. The port comes from `PORT`, then `API_PORT`, then 3001.

## How the applications communicate

```
Browser ──► Vite dev server (localhost:5173) ──/api/*──► Express (localhost:3001)
```

- The frontend uses relative URLs such as `fetch('/api/version')`.
- In development, the Vite proxy (`apps/web/vite.config.ts`) forwards every `/api/*` request to Express. The browser sees a single origin, so no CORS setup is needed.
- Ports can be changed with the `API_PORT` and `WEB_PORT` environment variables.
- Express calls TMDB over HTTPS with credentials from environment variables. The browser never calls TMDB directly, so the API key is not exposed.
- In production there is no Vite: Express serves the frontend and the API from the same origin, so relative `/api` URLs keep working and still no CORS is needed. The whole application deploys as one Node.js web service (build: `npm run build`, start: `npm start`).

## Decisions intentionally left open

These are yours to decide based on your requirements. Choose the simplest option that works, and record the choice below.

- **Data storage** — guests have no library data; registered users' accounts, sessions, Watchlist, Watched list and viewing history use PostgreSQL; the movie catalog is loaded from TMDB by the backend.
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
| POST | `/api/auth/register` | Create an account from `firstName`, `lastName`, `email`, `password`; sets an HttpOnly session cookie. | `201 { user }`, `400 { error }` (validation), `409 { error }` (duplicate email), `503 { error }` (database not configured) |
| POST | `/api/auth/login` | Sign in with `email` and `password`; sets a fresh HttpOnly session cookie. | `200 { user }`, `400 { error }` (validation), `401 { error }` (bad credentials), `503 { error }` (database not configured) |
| POST | `/api/auth/logout` | Delete the current session and clear the cookie. | `204` |
| GET | `/api/auth/me` | Return the signed-in profile from the session cookie. | `200 { user }`, `401 { error }` (no valid session) |
| GET | `/api/library` | List the signed-in user's Watchlist, Watched list and last 100 history entries. Requires session. | `200 { watchlist, watched, history }`, `401 { error }` |
| POST | `/api/library/watchlist` | Add a validated movie snapshot to the user's Watchlist, removing any Watched entry for the same `mediaType`/`movie id`. Requires session. | `201 { movieId, addedAt, movie }`, `400 { error }`, `401 { error }` |
| DELETE | `/api/library/watchlist/:mediaType/:movieId` | Remove one movie from the user's Watchlist. Requires session. | `204`, `400 { error }`, `401 { error }` |
| POST | `/api/library/watched` | Mark a movie watched for the user, removing it from the Watchlist in the same row and saving `watchedAt`. Requires session. | `201 { movieId, watchedAt, movie }`, `400 { error }`, `401 { error }` |
| DELETE | `/api/library/watched/:mediaType/:movieId` | Remove one movie from the user's Watched list. Requires session. | `204`, `400 { error }`, `401 { error }` |
| POST | `/api/library/history` | Record a viewed movie for the user. Requires session. | `201 { movieId, viewedAt, movie }`, `400 { error }`, `401 { error }` |
| GET | `/api/movies` | List catalog media for the browse view. Query: `category=movies\|animation\|series` (default `movies`), `page` (1–500, default 1), optional `search`, and optional filters `genre`, `yearFrom`, `yearTo`, `country` (ISO 3166-1 alpha-2 origin country), `minRating`, `maxRating`. `movies` uses TMDB movie catalog/Discover; `animation` uses movie Discover constrained to genre 16; `series` uses TMDB TV catalog/Discover and returns entries with `mediaType: 'tv'`. When filters are active the backend uses TMDB Discover (`with_genres`, `primary_release_date.gte/lte` or `first_air_date.gte/lte`, `with_origin_country`, `vote_average.gte/lte`, `with_text_query`, `sort_by=popularity.desc`, `include_adult=false`); plain Movies/Series search without filters still uses TMDB search endpoints, while Animation search always uses Discover with genre 16. Default rating bounds `0`/`10` are treated as no rating filter. | `200 { movies: Movie[], page, totalPages }`, `400 { error }` (invalid query/filter), `500 { error }` (unexpected), `502 { error }` (TMDB unavailable), `503 { error }` (TMDB not configured) |
| GET | `/api/movies/genres` | Genre options for the selected catalog category, from TMDB `/genre/movie/list` or `/genre/tv/list`. | `200 { genres: { id, name }[] }`, `400 { error }` (invalid `category`), `500 { error }` (unexpected), `502 { error }` (TMDB unavailable), `503 { error }` (TMDB not configured) |
| GET | `/api/movies/years` | Year options for the selected catalog category. Returns a fixed broad range (1800–2100, newest first); TMDB has no year-list endpoint. | `200 { years: number[] }`, `400 { error }` (invalid `category`), `500 { error }` (unexpected), `502 { error }` (TMDB unavailable), `503 { error }` (TMDB not configured) |
| GET | `/api/movies/countries` | Origin-country options for the country filter, from cached TMDB `/configuration/countries`. `code` is ISO 3166-1 alpha-2 for Discover `with_origin_country`. | `200 { countries: { code, name }[] }`, `500 { error }` (unexpected), `502 { error }` (TMDB unavailable), `503 { error }` (TMDB not configured) |
| GET | `/api/movies/:id` | Load details for one movie (not TV) by numeric TMDB id, including `genres`, `runtime`, `popularity`, `releaseDate`, `productionCountries`, `director`, `cast` and `videos` (YouTube trailers/teasers). | `200 { movie: Movie }`, `400 { error }` (invalid id or type), `404 { error }` (not found), `500 { error }` (unexpected), `502 { error }` (TMDB unavailable), `503 { error }` (TMDB not configured) |
| GET | `/api/tv/:id` | Load details for one TV entry by numeric TMDB id from `/tv/:id` and `/tv/:id/videos`, mapped into the same `Movie` shape with `mediaType: 'tv'` (`name`/`first_air_date`/`episode_run_time` become `title`/`releaseDate`/`runtime`). | `200 { movie: Movie }`, `400 { error }` (invalid id), `404 { error }` (not found), `500 { error }` (unexpected), `502 { error }` (TMDB unavailable), `503 { error }` (TMDB not configured) |

## Decision log

### 2026-12-21 — Account-only libraries, no guest storage or import

- **Context:** Requirements were tightened so guests may only browse, search and view details. Every Watchlist/Watched/history write must belong to a signed-in user in PostgreSQL, and no browser-local library data or guest import may remain.
- **Decision:** Removed `apps/web/src/watchlist.ts`, `watched.ts` and `history.ts` and all `localStorage` library reads/writes. `App.tsx` starts guests with empty lists, loads a signed-in library from `GET /api/library`, clears the view on logout, and shows a `role="alert"` message with Sign in/Sign up actions when a guest tries any Watchlist/Watched action. All library and history writes go through `/api/library/...` and `requireAuth`. Removed `POST /api/library/import` and its service/store/validation code; the `movie-explorer.*` keys are no longer read or written. No database migration was added, so existing PostgreSQL users, sessions, library rows and history rows are untouched.
- **Alternatives:** Keeping a guest fallback (rejected: browser data would not be account-owned), importing guest snapshots on auth (rejected: the requirement removes guest libraries), or changing the existing library schema (rejected: existing account data must be preserved).
- **Consequences:** Guests can still use the catalog and details pages, but Library actions prompt for authentication. Registered users keep their existing libraries; after logout the guest view is empty until the next sign-in. Fewer frontend modules and one fewer API endpoint to maintain. The earlier localStorage and import decisions below are historical.

### 2026-12-19 — Verified Postgres TLS, Origin-protected writes and compact header alignment

- **Context:** The previous hosted-database configuration disabled TLS certificate verification, and state-changing auth/library requests had no Origin check. Separately, on phone and tablet widths the search and account controls stacked instead of sitting on opposite sides of the header.
- **Decision:** Hosted Postgres connections now use `ssl: true`, keeping Node's default certificate verification; local/non-TLS connections are unchanged. A global `/api` middleware rejects `POST`, `PUT`, `PATCH` and `DELETE` requests whose `Origin` is present but not the same host, an explicitly configured `APP_ORIGIN`, or a local Vite dev origin; requests without an Origin remain available to non-browser clients. The session cookie is unchanged (HttpOnly, SameSite=Strict). Below `lg`, the header's search and account blocks are one vertically aligned row with space-between; the desktop layout is unchanged.
- **Alternatives:** Disabling verification (rejected: MITM risk), trusting `X-Forwarded-Host`/all loopback ports (rejected: spoofing and unnecessary exposure), rejecting every missing Origin (would break Supertest/non-browser clients), or moving the desktop search (explicitly out of scope).
- **Consequences:** Neon/Render need no extra CA configuration, and deployments with a separate frontend domain must set `APP_ORIGIN`. Browser CSRF attempts from another origin receive `403`. Phone/tablet users see Search and Alex/Log out opposite each other without overlap; desktop markup and placement stay as before.

### 2026-12-17 — Camera logo and three visible Library tabs

- **Context:** The previous product mark was a clapperboard, and the compact Library navigation only showed Watchlist and Watched. The user asked for a simple modern camera icon and all three Movies/Watchlist/Watched tabs at once without horizontal scrolling.
- **Decision:** Replaced the header and favicon artwork with a minimal monochrome camera on the unchanged orange tile; header dimensions, placement, MovieNote text and layout are unchanged. The Library tab bar is now a three-column grid (`grid-cols-3`, small text and reduced padding on phones) while the shared card/movie grid and Library body are untouched.
- **Alternatives:** A detailed camera illustration or larger logo (against the minimalist request), hiding tabs behind a menu (would not meet the requirement), or changing movie cards (explicitly out of scope).
- **Consequences:** The brand is a camera instead of a clapperboard; the older clapperboard decision below is historical. Phone, tablet and desktop users see all three Library destinations simultaneously. Unit and Playwright tests assert the SVG shape and tab visibility without horizontal overflow.

### 2026-12-17 — PostgreSQL accounts, DB-backed sessions and private libraries

- **Context:** Guests already had browser-local Watchlist/Watched data, but the user needed registration with First Name/Last Name/Email/Password, persistent login, secure cookies, protected APIs and per-user PostgreSQL data.
- **Decision:** Added `pg` and `bcryptjs` only. `users`, `sessions`, `library_entries` and `viewing_history` tables are created by idempotent SQL migrations in `apps/api/db/migrations/` (also run at startup). Passwords are bcrypt hashes. Login issues an opaque 32-byte token; only a SHA-256 hash is stored in `sessions`, while the browser receives an HttpOnly, SameSite=Strict cookie (`Secure` in production). `requireAuth` resolves the user ID from the cookie for every `/api/library` request; requests never carry another user's ID. `library_entries` uses `(user_id, media_type, movie_id)` as its primary key, which enforces Watchlist/Watched mutual exclusion. `AUTH_STORE=memory` provides equivalent in-memory adapters for automated tests only and is ignored in production.
- **Alternatives:** JWTs in localStorage (would expose tokens to scripts and complicate revocation), a session library or ORM (extra dependencies for a small schema), or storing only movie IDs (would require TMDB to render saved lists after it is unavailable).
- **Consequences:** Guest mode still works with no `DATABASE_URL`; account routes return `503` until PostgreSQL is configured. Deploys need `DATABASE_URL`; migrations run automatically on start, or explicitly with `npm run db:migrate`. First/Last name live on `users`, and viewing history is associated with the account ID. Password hashes and session-token hashes are never sent to the browser.

### 2026-12-17 — Guest library import on registration and sign-in

- **Context:** Guests must be able to use the Library before registering, and their existing Movies/viewing history, Watchlist and Watched data must follow them into an account without duplicates or data loss.
- **Decision:** `history.ts` stores guest viewing history in `movie-explorer.history`. On successful registration or sign-in, the frontend reads guest snapshots from `movie-explorer.watchlist`, `movie-explorer.watched` and `movie-explorer.history`, POSTs them to `/api/library/import`, then clears the guest keys. The backend validates each entry, de-duplicates by `mediaType:movieId` and uses `ON CONFLICT ... DO NOTHING`, so existing account entries win. When a movie is in guest Watchlist and Watched, Watchlist is inserted first and Watched wins.
- **Alternatives:** Requiring registration before Library use (rejected by the user), ID-only snapshots (would need extra TMDB requests), or upserting imported data (could overwrite a newer account choice).
- **Consequences:** A guest can sign up or sign in at any time and keep their saved data. After import, signed-in writes go to PostgreSQL and localStorage is no longer updated; logout restores the empty guest state. The old localStorage key names are preserved for compatibility.

### 2026-12-17 — MovieNote branding and clapperboard mark

- **Context:** The product was still branded "Movie Explorer" in the page title, header, favicon and project documentation, and the header/favicon used a generic film-strip icon.
- **Decision:** Renamed the product to MovieNote across visible UI, browser title, favicon, tests and documentation. The header and favicon initially used a minimal clapperboard mark on the existing orange accent tile; the header kept its current size, placement and styling. **Superseded later the same day by the camera mark above.**
- **Alternatives:** Keep the film-strip icon (not a distinct product mark), render a raster favicon (extra asset maintenance), or rename the `movie-explorer.*` localStorage keys (would discard users' saved Watchlist/Watched data).
- **Consequences:** Branding is consistent without changing layout or behaviour. Existing `movie-explorer.watchlist` and `movie-explorer.watched` keys remain intentionally unchanged for data compatibility.

### 2026-12-17 — Series results stay TV-only at the mapping boundary

- **Context:** Series already uses `/discover/tv` and `/search/tv`, but the shared page mapper accepted every upstream row and labelled it `tv`. A mixed TV endpoint response could therefore surface a movie-shaped entry in the Series catalog.
- **Decision:** TV page mapping now rejects rows explicitly marked `media_type: 'movie'` or lacking TV-style `name`/`original_name`, and prefers TV name fields when mapping titles. Plain Series search still uses `/search/tv`; filtered Series search still uses `/discover/tv` with `first_air_date`, origin-country, rating, genre and text parameters.
- **Alternatives:** Filtering in the browser (too late and would not protect other consumers), adding a separate TV-only catalog endpoint (would duplicate the existing category contract), or trusting every upstream TV response to be pure (leaves the reported failure mode possible).
- **Consequences:** Series results, TV-detail enrichment, pagination and client-side sorting stay on TV data. Movie and Animation behavior is unchanged. Unit and Playwright coverage assert that movie-shaped rows are dropped and no movie endpoint is used for Series.

### 2026-12-16 — Consistent dropdown arrows and catalog heading refinements

- **Context:** Native select arrows sat flush against the right edge, Series still used "Popular TV shows", and category headings were the same size/spacing as the Home section heading.
- **Decision:** Added a shared `.dropdown-select` CSS class with a custom SVG arrow inset 6px from the right and applied it to every native dropdown. Category sections now use `text-2xl` with `mt-9` (Home stays `text-xl` with `mt-12`), and Series uses the subtitle "Popular Series".
- **Alternatives:** Adding per-select inline padding or separate styles (inconsistent and harder to maintain), or changing the Home heading too (the refinement was explicitly for catalog categories).
- **Consequences:** All dropdowns keep their existing dimensions and behaviour while their arrow has consistent breathing room. The design-token colour keeps the arrow legible on dark surfaces. Unit and Playwright coverage assert the shared class/style and the Series subtitle.

### 2026-12-16 — Home-only featured trailer and consistent collapsible filters

- **Context:** The Discover banner was tied to `section === 'home'`, but the desktop Content type selector mapped Movies back to Home, so the trailer appeared for a category selection and was inconsistent with Animation/Series. Movies and Animation also showed the category name twice (`h1` plus descriptive `h2`), Series used `TV Shows` for its descriptive heading, and filters were permanently visible on desktop while collapsible elsewhere.
- **Decision:** Every Content type choice now selects its real catalog section, leaving `home` exclusively for the Home navigation/logo/bottom-nav destination; the featured banner and its trailer request remain gated on Home. Catalog pages render only the descriptive `h2` and subtitle ("Movies Popular right now", "Animation Popular animated movies", "Series Popular Series") while Home keeps its `Discover movies` page title. Category headings use `text-2xl` with `mt-9` instead of Home's `text-xl` with `mt-12`. The existing Filters button toggles one hidden-by-default panel at every width; the desktop-only Content type select lives inside that panel. All dropdowns share the `.dropdown-select` custom arrow inset from the right edge.
- **Alternatives:** Keep mapping Movies to Home (would show the trailer on a category), add a separate trailer flag (would let section and trailer visibility disagree), duplicate the category name as a page title (explicitly unwanted), or keep desktop filters always visible (inconsistent with mobile/tablet).
- **Consequences:** Selecting Movies/Animation/Series from the filters never shows the Discover banner; returning Home restores it with a fresh featured pick. `restartCatalog()` now increments the reload token so a navigation with an unchanged catalog query still refetches instead of leaving a loading state. All filter values and backend behavior are unchanged, but desktop users must open Filters before changing filters or Content type. Unit and Playwright coverage assert the Home-only banner, headings, and collapsed/expanded panel at all layouts.

### 2026-12-15 — Backend-driven catalog filters via TMDB Discover

- **Context:** Catalog filters were applied client-side to the loaded page and their options were derived from that page/sample data. This meant filters could not affect TMDB result selection or pagination, and country/year metadata did not match the full catalog.
- **Decision:** Moved catalog filtering to the backend. `GET /api/movies` now accepts `genre`, `yearFrom`, `yearTo`, `country`, `minRating`, `maxRating` (plus existing `search`, `category`, `page`) and uses TMDB Discover for filtered catalog requests: `with_genres`, `primary_release_date.gte/lte` (movie/animation) or `first_air_date.gte/lte` (series), `with_origin_country`, `vote_average.gte/lte`, `with_text_query`, `sort_by=popularity.desc`, `include_adult=false`. Plain Movies/Series search without active filters still uses TMDB search endpoints; Animation search always uses Discover with genre 16 instead of post-filtering one search page. Added `GET /api/movies/genres?category=...` (TMDB genre lists). `GET /api/movies/years?category=...` now returns a fixed broad 1800–2100 range because TMDB has no year-list endpoint. `GET /api/movies/countries` now returns `{ code, name }` from cached TMDB `/configuration/countries`, using ISO 3166-1 alpha-2 codes for Discover. The frontend loads filter metadata independently, sends filters to the backend, resets pagination to 1 when filters/category change, preserves search/other filters/sort across content-type changes, and remaps/resets only an incompatible genre. Sorting remains client-side over the returned page. Section subtitle texts under Movies/Animation/Series were removed without redesign.
- **Alternatives:** Keep client-side filtering over one loaded page (incomplete coverage), add a separate filter endpoint (extra contract without benefit), or sample years/countries from catalog pages (stale/incomplete and still page-bound).
- **Consequences:** Filters now affect TMDB-backed results and pagination, and metadata is category-aware where needed. Limitations are documented: TMDB Discover has no production-country filter so country uses origin country; combining search with Discover relies on undocumented `with_text_query` reported to work; year options are a fixed range rather than catalog-derived years. Default rating bounds `0`/`10` are treated as no filter to avoid accidental exclusion.

### 2026-12-15 — Desktop content type selector and tablet layout

- **Context:** Animation and Series were only reachable from the compact bottom navigation, and the compact layout changed at 640px (`sm`), leaving tablets with a stretched phone grid and desktop navigation too early.
- **Decision:** Added a desktop-only Content type select (`movies`/`animation`/`series`) to the existing filter panel. It shares `section`/`catalogCategory` state with the bottom navigation and uses the same TMDB-backed category requests, but keeps the current search, filters and sorting. The compact navigation, collapsible Filters panel and library tabs now switch at `lg` (1024px), with `md` (768px) tablet adaptations: a centered floating bottom bar, roomier filter controls and three-column cards with larger padding/type. Desktop grids and spacing from 1024px upwards are restored with `lg` overrides.
- **Alternatives:** A second set of navigation buttons (duplicate accessible names and logic), resetting the catalog search on desktop selection (would lose user context), moving the breakpoint only at `sm` (kept the tablet problem), or stretching the phone layout to 1023px (poor use of tablet width).
- **Consequences:** Desktop users can choose all three catalogs inline without leaving the filters; mobile navigation is unchanged. Unit and Playwright coverage assert the category URLs, preserved controls and tablet/desktop grid widths.

### 2026-12-15 — Random Discover hero and mobile sections

- **Context:** The Discover hero always used the first popular movie, phones had an always-visible filter bar and full-width cards, and Animation/Series needed real destinations without disturbing desktop navigation or the Watchlist/Watched views.
- **Decision:** `App.tsx` keeps `view` (rendered content: `movies`/`watchlist`/`watched`) separate from `section` (highlighted destination: `home`/`movies`/`animation`/`series`/`library`). The featured movie is derived from the currently loaded catalog page with a `featuredSeed` state that changes when Home opens, the catalog is retried or pagination changes, so no extra catalog request is needed. Phones get a compact Filters button that toggles the existing filter panel, a two-column movie grid and a fixed bottom navigation; Library opens the existing Watchlist/Watched views with their own mobile tabs. `index.css` applies pointer cursors to interactive controls only.
- **Alternatives:** A new `/api/movies/random` endpoint (extra request and backend state), always showing the first popular movie (not random), an always-visible mobile filter bar (too tall), overloading `view` for navigation (would lose the active section), or removing desktop tabs (would break the existing layout).
- **Consequences:** Opening Home or refreshing the page shows a new featured pick from the current catalog page; its trailer still costs one cached details request. Desktop layout and all existing accessible labels remain unchanged. Mobile cards keep the same poster aspect ratio, and saved Watchlist/Watched snapshots stay media-type-namespaced by the earlier decision.

### 2026-12-15 — Animation and Series catalog categories with media-type-aware IDs

- **Context:** The UI needs separate Animation and Series sections. TMDB's popular movie page is too sparse for Animation, TV uses different endpoints and fields, and TMDB movie and TV ids can overlap in the browser-local Watchlist/Watched snapshots.
- **Decision:** `GET /api/movies` accepts `?category=movies|animation|series`. `animation` browses `/discover/movie?with_genres=16&sort_by=popularity.desc` and filters `/search/movie` results by the Animation genre, because TMDB search has no genre filter. `series` uses `/tv/popular` and `/search/tv`; TV details/videos come from the new `GET /api/tv/:id`. `Movie` carries an optional `mediaType`, TV entries set it to `tv`, and repository caches/genre lists are keyed by media type. Saved snapshots should keep `mediaType` and namespace ids by media type so a movie and a TV entry with the same numeric id cannot collide.
- **Alternatives:** Deriving Animation from `/movie/popular` (too few animated titles), hard-coded catalogs (stale), routing TV through `/api/movies/:id?type=tv` (ambiguous IDs and a changed existing contract), or numeric-only snapshots (collisions).
- **Consequences:** Two extra TMDB endpoint families and one new API route. Default movie calls keep their existing signatures and older snapshots without `mediaType` remain movies; consumers must pass the category for Animation/Series and use `/api/tv/:id` for TV details.

### 2026-12-14 — Compact always-visible two-row filter bar and a taller details hero

- **Context:** The filter bar had grown into a single wrapping row whose controls changed position between breakpoints, the country search field sat as a separate input above its select, and the details hero was only as tall as its content (~500px), so the backdrop trailer stopped above the Director block. The Discover banner also had to reliably play the featured movie's real trailer again.
- **Decision:** The filter bar stays visible at every width (no collapse toggle) and is laid out in two rows. Row one holds the year range, genre, country and sort; row two holds the rating range and Clear Filters. Between `md` and `xl` the row-one fields use a two-column grid; on mobile everything stacks in one column. The country search input and the country select now share one bordered rounded control, so the search filters the same natively scrollable option list the selection comes from, and search and selection can be reset independently. The details hero got `min-h-[560px] sm:min-h-[680px] lg:min-h-[760px]`, letting the background trailer cover the title, metadata and Director block, while the content keeps flowing past the minimum if it grows taller. The Discover banner resolves the featured movie's trailer when the featured movie changes (skipping a refetch for the same movie), still mounts the embed only while the banner is on screen, fetches a trailer even when the featured movie only has a poster, and falls back to artwork when no trailer exists.
- **Alternatives:** An expandable filter panel (the bar must stay visible), a native two-handle range input (not supported by HTML), a fully custom country dropdown (the paired search field plus native select keeps keyboard behaviour and scrollbar for free), or a fixed hero height (content would be clipped or stretched).
- **Consequences:** Filters, sorting, search, pagination, details navigation and Watchlist/Watched behaviour are unchanged; the filter bar takes more vertical space on small screens but never overflows horizontally. Resolving the Discover banner trailer costs one cached details request per featured movie.

### 2026-12-14 — Year and rating ranges, full country list, brighter trailer backgrounds

- **Context:** The filter bar offered single-year and minimum-rating dropdowns, and the country filter only listed countries from the current TMDB page. Users needed arbitrary inclusive year and rating ranges, the full set of production countries, and trailer backgrounds that were visible behind the existing text.
- **Decision:** The Year dropdown became two compact numeric inputs (From/To). Empty fields mean no boundary; entering a boundary past the other one clamps the other field, so the minimum can never exceed the maximum. The Rating dropdown became an inclusive 0–10 range controlled by a dual-handle slider and two numeric inputs with a 0.5 step; the default 0–10 means "all ratings" (unrated movies included), and changing one bound clamps the other. Added `GET /api/movies/countries`, backed by TMDB's cached `/configuration/countries` endpoint, to provide every country name; the country selector merges those with the current page's countries and has a search field that filters the (natively scrollable) option list. All filters still apply client-side to the loaded page and are independent, so changing one preserves the others; Clear Filters resets both ranges to their defaults. The trailer iframe gets a small brightness/saturation/contrast boost and the Discover/details gradient overlays were made lighter, keeping darker gradients only on the text sides.
- **Alternatives:** Native two-handle range input (not supported by HTML), hard-coded country or year lists (would not reflect TMDB data), server-side range filtering (TMDB has no combined filter endpoint), or removing overlays entirely (would break text contrast).
- **Consequences:** Range filters work on the current TMDB page, consistent with the existing pagination model. The country list depends on the new endpoint and falls back to the page's countries if it fails. The `/api/movies/years` endpoint remains for compatibility but is no longer used by the frontend. Trailer visibility improves without changing autoplay, muting or the dedicated details player.

### 2026-12-13 — Trailers, production countries, wider year/rating/country filters

- **Context:** Posters, sorting and the Watched badge were already reworked. New requirements asked for trailer backgrounds (Discover banner and movie details), a dedicated trailer player, readable production countries on cards and details, a Country filter, a much wider and scrollable Year filter, new minimum-rating thresholds (`5.0+` down to `1.0+`), and removal of the Popularity sort option.
- **Decision:** `movie/{id}` details requests gained `production_countries`, and the API-facing `Movie` gained optional `productionCountries`; list pages copy them from the existing per-movie details enrichment, so no extra request is made per card. Trailer videos come from TMDB's `movie/{id}/videos` endpoint, are cached per movie and returned only by `GET /api/movies/:id` so list responses stay lean. The backend maps YouTube videos into `MovieVideo` and the UI orders official trailers first, then other trailers, then teasers, ignoring clips. A cached `GET /api/movies/years` endpoint samples the first popular pages for the wide Year filter. Sorting now offers Rating (default), Release Date and Title only. The Discover banner and the details hero render a muted, looped, chrome-free YouTube background that unmounts when scrolled out of view or when `prefers-reduced-motion` is set, with backdrop/poster fallbacks. The details view has a separate player with sound, trailer selection when several exist, and a "Trailer not available." message.
- **Alternatives:** Fetching videos for every list card (N+1 requests and needless bandwidth), using a hard-coded country or year list (would not reflect TMDB data), embedding the background video with visible controls (would not behave like artwork), or using a client-side video library dependency (unnecessary for YouTube embeds).
- **Consequences:** The year filter is wide and stable across pages but reflects a cached sample of the popular catalog rather than every TMDB year. Trailers depend on YouTube being reachable in the browser; failures and missing videos fall back to artwork. `productionCountries` and `videos` stay optional, so saved Watchlist/Watched snapshots and older API mocks keep working.

### 2026-12-13 — Movie filters and sorting, single Watched badge, brighter posters

- **Context:** The Movies page needed year, genre and minimum-rating filters plus popularity/rating/release-date/title sorting that combine with live search. TMDB list responses carry popularity and a full release date, but the API-facing `Movie` shape only exposed `releaseYear`. Watched movies were also marked twice on a card (poster badge and bottom label), and poster artwork looked dim under a heavy overlay.
- **Decision:** Added optional `popularity` and `releaseDate` (YYYY-MM-DD) to `Movie` and map them from TMDB list/details responses, keeping them optional for older responses and stored snapshots. The frontend filters and sorts the page it already fetched, so no extra API requests are made: year and genre options are derived from the loaded movies, rating thresholds are 6.0+/7.0+/8.0+/9.0+, and "Clear Filters" resets all filters and returns sorting to Popularity. The existing debounced search request is unchanged and combines with the client-side filters. Watched movie cards keep only the poster badge: the bottom Watched label and its footer were removed. Poster images get a small brightness/saturation boost and a lighter bottom gradient, and the hero backdrop is slightly more opaque while its text-side gradients keep the copy readable.
- **Alternatives:** Server-side filtering/sorting (TMDB has no combined filter endpoint, and it would need extra requests and new pagination semantics), hard-coded year/genre lists (would not reflect actual TMDB data), keeping the duplicate Watched label (explicitly unwanted), or brightening posters by removing overlays entirely (would hurt contrast of overlaid badges and the fade into the card).
- **Consequences:** Filters and sorting apply to the current TMDB page, matching the existing pagination model. Year and genre options reflect the movies on that page; a selected value stays selectable when later pages do not contain it. `popularity`/`releaseDate` stay optional, so saved Watchlist/Watched snapshots and older API mocks keep working.

### 2026-12-13 — Cinematic dark UI with centralized design tokens

- **Context:** The application needed a complete visual redesign in a modern cinematic dark style with orange accents, while keeping every existing behaviour, API contract, accessible name and test intact. Hard-coded colours scattered across components would make future retheming expensive.
- **Decision:** Added design tokens in `src/index.css` via Tailwind CSS 4's `@theme` block: `graphite` (#242424) background, `graphite-deep` (#1C1C1C) header/secondary surfaces, `card` (#303030) cards, `accent` (#F97316) / `accent-hover` (#FB923C) actions and highlights, `ink` (#F5F5F5) / `muted` (#A3A3A3) text and `line` (#3F3F3F) borders, plus shared card/glow shadows. Components only use the generated utilities. `App.tsx` was restructured into a sticky streaming-style header (brand, pill navigation with orange active state, search), a featured-movie hero on the Movies page, shared poster-forward cards for Movies/Watchlist/Watched, and a backdrop-led details view. Navigation, search, pagination, Watchlist/Watched actions, localStorage backfill, loading/error/empty states and all user-visible labels are unchanged. The page title and favicon were updated to MovieNote.
- **Alternatives:** Keeping ad-hoc Tailwind palette classes (fast now, but changing the palette later means editing every component), a full component-library dependency (unnecessary for this size) or CSS-in-JS (extra runtime and another dependency).
- **Consequences:** The entire colour scheme can be changed in `src/index.css`; no component contains a literal colour. The redesign is presentational only, so backend logic, API shapes, TMDB integration and stored snapshots are untouched. The hero and card components live inside `App.tsx`; if the UI grows further it should be split into files.

### 2026-12-13 — Genres/runtime on all cards and TMDB credits on details

- **Context:** Genres and runtime were only available from the movie details endpoint, so cards in Movies, Watchlist and Watched could not show them. Movie details also lacked the director and cast. TMDB list responses contain only `genre_ids` and no runtime, and credits are only returned by the details endpoint.
- **Decision:** List and search responses now include `genres` (mapped from `genre_ids` with TMDB's `/genre/movie/list`, cached for 24 hours) and `runtime` (loaded from `/movie/{id}` with at most 6 parallel requests, cached for 1 hour; parallel/duplicate lookups are de-duplicated and missing movies are cached as well). `GET /api/movies/:id` requests `/movie/{id}?append_to_response=credits`, so director and the first five cast members arrive with the same request and later card/list lookups reuse the cached details. `Movie` gains optional `director` and `cast`. The frontend renders a shared genres + runtime line on every card type and Director/Cast sections on the details page. Watchlist/Watched snapshots saved before these fields existed are completed once from `GET /api/movies/:id` when their view is opened and saved back to localStorage; failed lookups leave the snapshot unchanged.
- **Alternatives:** Fetching details for every card from the browser (N browser requests per view and duplicate work), showing runtime only where it was already known (would not meet the requirement), or a bulk TMDB endpoint (TMDB has none).
- **Consequences:** The first browse/search request in a cache window costs one genre request plus one details request per movie on the page; afterwards those movies are served from the cache (1 hour TTL). A single failing details lookup only hides that movie's runtime/genres instead of failing the page. Stored snapshots remain backward compatible and gain the fields after their first view.

### 2026-12-11 — TMDB as the movie data provider

- **Context:** The catalog started as a local sample. The app needs real popular movies, title search, details, posters/backdrops, release dates, genres and ratings, while keeping TMDB credentials on the backend and preserving all five User Stories.
- **Decision:** Added `TmdbMovieRepository` behind the existing `MovieRepository`/`MovieService` boundary. It uses TMDB's `/movie/popular`, `/search/movie` and `/movie/{id}` endpoints, maps responses to the existing `Movie` shape, builds image URLs from `poster_path`/`backdrop_path`, and reads language/pages from TMDB. `GET /api/movies` keeps `{ movies }` and adds `page`/`totalPages`; `?search=` uses TMDB search and `?page=` is validated (1–500). Movie details include `genres`; both list and details include `backdropUrl`. Authentication uses `TMDB_ACCESS_TOKEN` (Bearer, preferred) or `TMDB_API_KEY` (`api_key`), loaded from environment variables (`src/env.ts`), never from the frontend. Network/HTTP/invalid-response failures become `502`, missing credentials become `503`, and unexpected errors stay `500`. The frontend adds Prev/Next pagination, a details backdrop and genres, and keeps `backdropUrl`/`genres` optional in stored Watchlist/Watched snapshots so previously saved movies keep loading.
- **Alternatives:** Calling TMDB directly from React (would expose credentials), keeping the local catalog as a fallback (would hide misconfiguration and mix real and fake data), adding an HTTP client dependency (Node's built-in `fetch` is enough), or adding a client-side router (the in-place details view still works). For tests, a local TMDB fixture server plus mocked repository `fetch` avoids real external requests.
- **Consequences:** The frontend contract is stable (`{ movies }` still works for older mocks/consumers) while gaining pagination metadata. Every catalog/search/details request needs a configured TMDB key; without one the UI shows an error state with retry. TMDB page 1 is the default "popular" list, matching the resolved requirements question. Watchlist/Watched remain browser-local snapshots and do not depend on TMDB availability after they are saved.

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

### 2026-12-10 — Server-side title search on `GET /api/movies` (superseded by TMDB search)

- **Context:** Story 2 requires searching movies by title, with a visible error state when the search request fails and a reset back to the default list. The search therefore has to go through the backend, like the browse list.
- **Decision:** `GET /api/movies` accepts an optional `search` query parameter. `MovieService.listMovies(search?)` filters the repository result by case-insensitive substring match on `title`, after trimming; a missing or blank `search` returns the full catalog. A non-text `search` (for example a repeated `?search=a&search=b`) is rejected with `400 { error }`. The endpoint keeps its `{ movies }` response shape and the results are not paginated.
- **Alternatives:** Filtering in the browser (no request could fail, so the error/retry criterion would not be real, and a remote data source would need different code), or a separate `/api/movies/search` route (same response shape as the list endpoint, so it would only duplicate it).
- **Consequences:** The frontend has one fetch path with an optional search term, and the UI shows real loading, error, no-results and reset states. Search matches only `title`. When a data source with native search (for example TMDB) is added, filtering can move from the service into that repository implementation without changing the HTTP contract.

### 2026-12-09 — Local movie catalog behind repository/service (superseded by TMDB)

- **Context:** Story 1 requires a browseable movie list. The data source is not chosen yet, but the app must keep the frontend consuming the backend API and allow a future TMDB integration without frontend changes.
- **Decision:** Added `GET /api/movies` backed by a `MovieRepository`/`MovieService` layer in `apps/api/src/movies/`. The current implementation is `LocalMovieRepository` with realistic sample movie data. The API returns an API-facing `Movie` shape (`id`, `title`, `releaseYear`, `posterUrl`, `overview`, `rating`).
- **Alternatives:** Hard-code movies in the frontend (would break the API boundary and require rework), or integrate TMDB now (requires secrets and external dependency before it is needed).
- **Consequences:** The frontend depends on a stable backend contract, not on the data source. A TMDB repository/provider can be added later by mapping TMDB fields to the same `Movie` shape. The catalog is static for now (no search/details endpoints yet).
