# Product Requirements

## 1. Product overview

**MovieNote** is a web application for discovering movies, keeping a personal Watchlist, and remembering what you have already watched.

The MVP lets a person browse movies, search by title, view key details for a movie, add movies to a Watchlist, mark movies as watched, and look back at the Watched list. The goal is a small but complete experience: a user can find a movie, learn about it, and return to it later.

## 2. Users

- **Movie fan** — a person who wants to find movies to watch and remember interesting ones.

Guests can browse movies, search by title and view movie details. The Library (Watchlist, Watched list and viewing history) requires an account: registered users get a personal, PostgreSQL-backed library, and a signed-in browser is identified by an HttpOnly session cookie. See section 8.

## 3. User stories

1. As a movie fan, I want to see a list of movies so that I can discover something to watch.
2. As a movie fan, I want to search movies by title so that I can find a specific movie.
3. As a movie fan, I want to open a movie's details so that I can decide whether it interests me.
4. As a movie fan, I want to add or remove a movie from my Watchlist so that I can keep track of movies I want to watch.
5. As a movie fan, I want to mark a movie as watched and keep track of when I watched it so that I can maintain a history of movies I have already seen.

## 4. Scope

### In scope (MVP)

- A movie list view showing multiple movies.
- Search by movie title.
- A movie details view for a selected movie.
- Add to Watchlist and remove from Watchlist actions.
- A way to mark a movie as watched from the Watchlist.
- A Watchlist view/list and a Watched view/list.
- Visible loading, empty, and error states for the main views and actions.
- Basic responsive layout (usable on desktop and mobile widths).

### Out of scope

- Sharing the Watchlist or the Watched list between registered users (each account is private).
- Social features, account recovery, email verification, or password reset.
- Movie reviews, ratings submitted by users, or comments.
- Streaming, playback, or links to watch providers.
- Recommendations, "similar movies", or personalized feeds beyond the Watchlist and the Watched list.
- Recording when or how many times a movie was rewatched after it was marked as watched.
- Advanced filters (genre, year, rating, etc.) and sorting controls.
- Editing movie data.
- Pagination/infinite scroll beyond what is needed to show the initial movie list (the initial list may show a fixed first page of results).

## 5. Acceptance criteria

### Story 1 — Browse movies

- Given the user opens the app, when the movie list loads successfully, then the user sees a list of movies.
- Each movie in the list shows at least: poster image (or a clear placeholder when no poster is available), title, and release year.
- Given the movie list is loading, when the user is waiting, then a loading state is visible.
- Given the movie list cannot be loaded, when the request fails, then the user sees an error message and can retry.
- Given there are no movies to show, when the list is empty, then the user sees an empty-state message (not a blank screen).

### Story 2 — Search by title

- Given the user enters a movie title into the search field and submits the search, when matching movies exist, then the list shows matching movies.
- Given the user submits a search with no matches, when the result is empty, then the user sees a "no results" message.
- Given the user clears the search (or uses an obvious reset action), when the search is cleared, then the app returns to the default movie list.
- Given the search request fails, when the error occurs, then the user sees an error message and can retry.

### Story 3 — Movie details

- Given the user selects a movie from a list, when the details view opens, then the user sees the movie's details.
- The details view shows at least: title, release year, poster image (or placeholder), overview/description, and rating (or "Not rated" when unavailable).
- Given the movie details are loading, when the user is waiting, then a loading state is visible.
- Given the movie details cannot be loaded, when the request fails, then the user sees an error message and can retry or go back to the list.

### Story 4 — Watchlist

As a user, I want to add movies to my Watchlist and remove them when I no longer plan to watch them, so that I can keep track of movies I want to watch.

**Acceptance criteria:**

- A user can add a movie to the Watchlist.
- A user can remove a movie from the Watchlist.
- The interface clearly indicates whether a movie is already in the Watchlist.
- Movies in the Watchlist remain there after the page is reloaded.
- A movie cannot be in both the Watchlist and the Watched list at the same time.

### Story 5 — Watched Movies

As a user, I want to mark movies from my Watchlist as watched and keep track of when I watched them, so that I can maintain a history of movies I have already seen.

**Acceptance criteria:**

- A user can mark a movie in the Watchlist as watched.
- When a movie is marked as watched, it is automatically removed from the Watchlist and added to the Watched list.
- The date when the movie was marked as watched is saved automatically.
- The Watched list displays each movie's poster, title, release year, and date watched.
- A user can remove a movie from the Watched list.
- The Watched list displays an appropriate empty state when there are no movies.
- Changes to the Watched list remain saved after the page is reloaded.
- A movie cannot be in both the Watchlist and the Watched list at the same time.

## 6. Data

### Movie

Information shown for a movie (source of movie data is an architecture decision):

- **id** (required) — unique identifier for the movie.
- **title** (required) — movie title.
- **release year** (required, display as year; may be shown as "Unknown" if missing from source) — year the movie was released.
- **poster** (optional) — image URL; UI shows a placeholder when missing.
- **overview** (optional) — short description; UI shows "No overview available." when missing.
- **rating** (optional) — average rating score; UI shows "Not rated" when missing.

### Watchlist entry

- **movie id** (required) — id of the movie in the Watchlist.
- **added at** (optional) — time the movie was added to the Watchlist (useful for ordering; not required to display).

### Watched entry

- **movie id** (required) — id of the movie in the Watched list.
- **watched at** (required) — the date the movie was marked as watched; saved automatically and shown in the Watched list.

The Watchlist and the Watched list store references to movies. Each view must be able to display the movies' title, year, and poster (and, for the Watched list, the date watched) using stored movie data or by fetching movie details.

A movie is in at most one of the two lists: marking a Watchlist movie as watched removes it from the Watchlist and adds it to the Watched list.

## 7. Open questions

Resolved decisions (see `docs/architecture.md`):

- **Movie data source:** TMDB, called only by the backend. Ratings use TMDB's 0–10 scale, rounded to one decimal; missing or zero ratings show "Not rated". Image URLs come from TMDB.
- **Default movie list:** TMDB popular movies. The list and search results are paginated by the backend.
- **Watchlist and Watched storage:** PostgreSQL rows for registered users only; each row stores `movieId` plus enough movie data to render the lists, not IDs only. No movie library data is kept in browser `localStorage`.
- **Watched date display:** locale-dependent `en-US` short format, for example `Dec 10, 2026`. The list keeps insertion order (most recently added last).

Still open:

- Should the rating be shown as `8.7` (current) or `8.7/10`?

## 8. Accounts and personal libraries

### Registration and profile

- The Sign Up form has exactly four fields: First Name, Last Name, Email, Password.
- First Name and Last Name are stored in the user's PostgreSQL profile.
- Email is unique; duplicate registration is rejected.
- Passwords are hashed with bcrypt. Plain-text passwords, session tokens and movie library data are never stored in browser `localStorage`.
- Invalid input is rejected with a visible error on both the form and the API.
- Registration sends an email confirmation link (Brevo HTTP API). The account is created even if email delivery fails, and the user can request another link with "Resend email" both after sign-up and when sign-in is rejected for an unverified address.
- Confirming email happens only when the user clicks the button on `/verify-email`, never on page load. Unverified accounts cannot sign in.
- Changing the email address requires the current password, sends a confirmation link to the new address and a notice to the old address. The current address stays active and verified until the new one is confirmed.

### Password reset

- "Forgot password?" opens a form that sends a single-use reset link to the entered address. The response is identical whether the account exists or email sending fails.
- The reset link page (`/reset-password`) has two password fields (new password and confirmation). Confirming the reset invalidates all existing sessions for the account.
- Tokens are CSPRNG values; only their SHA-256 hashes are stored in PostgreSQL. Verification and email-change tokens expire after 24 hours; password-reset tokens expire after 1 hour.
- All endpoints that send email are rate-limited per IP and per email address.

### Session and access

- Sign In and Log Out work; a signed-in user stays signed in after a page refresh or browser reopen until the session expires or they log out.
- Authentication uses a secure HttpOnly cookie. Private API endpoints require a valid server-side session and reject unauthenticated requests.
- Each user can read and change only their own Watchlist, Watched list and viewing history.

### Guest mode

- A guest can browse movies, search by title and view movie details without registering.
- A guest cannot add or remove movies from the Watchlist or Watched list, and no guest viewing history is stored.
- If a guest tries a Watchlist or Watched action, the app shows a message asking them to log in or register.
- There is no guest library and no guest-library import on registration or sign-in. Signing in loads the existing account library; existing account data is never overwritten by browser data.
- A movie remains in at most one of the account's two lists.

### Navigation

- The Movies, Watchlist and Watched tabs are all visible at the same time in the Library at phone, tablet and desktop widths, without horizontal scrolling.
- The camera mark on the orange tile is the MovieNote logo in the header and favicon; header size, placement and layout are unchanged.
