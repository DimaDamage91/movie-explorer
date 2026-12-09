# Product Requirements

## 1. Product overview

**Movie Explorer** is a web application for discovering movies and keeping a personal list of favorites.

The MVP lets a person browse movies, search by title, view key details for a movie, and save or remove movies from a Favorites list. The goal is a small but complete experience: a user can find a movie, learn about it, and return to it later.

## 2. Users

- **Movie fan** — a person who wants to find movies to watch and remember interesting ones.

No user accounts are part of the MVP. The same browser/device is treated as one user.

## 3. User stories

1. As a movie fan, I want to see a list of movies so that I can discover something to watch.
2. As a movie fan, I want to search movies by title so that I can find a specific movie.
3. As a movie fan, I want to open a movie's details so that I can decide whether it interests me.
4. As a movie fan, I want to add or remove a movie from Favorites so that I can keep a personal shortlist.
5. As a movie fan, I want to view my Favorites list so that I can quickly return to movies I saved.

## 4. Scope

### In scope (MVP)

- A movie list view showing multiple movies.
- Search by movie title.
- A movie details view for a selected movie.
- Add to Favorites and remove from Favorites actions.
- A Favorites view/list.
- Visible loading, empty, and error states for the main views and actions.
- Basic responsive layout (usable on desktop and mobile widths).

### Out of scope

- User accounts, sign-in, or profiles.
- Sharing favorites between devices or users.
- Movie reviews, ratings submitted by users, or comments.
- Streaming, playback, or links to watch providers.
- Recommendations, "similar movies", or personalized feeds beyond Favorites.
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

### Story 4 — Add/remove Favorites

- Given the user is viewing a movie that is not in Favorites, when the user chooses "Add to Favorites", then the movie is saved to Favorites and the UI shows it as favorited.
- Given the user is viewing a movie that is already in Favorites, when the user chooses "Remove from Favorites", then the movie is removed from Favorites and the UI shows it as not favorited.
- Given a movie is in Favorites, when the user sees that movie in the movie list or details view, then its favorited state is visible.
- Given the user adds or removes a favorite, when the app is reloaded in the same browser, then the Favorites list reflects the change (favorites persist across reloads).

### Story 5 — Favorites list

- Given the user opens the Favorites view, when they have saved favorites, then they see their saved movies.
- Given the user opens the Favorites view, when they have no saved favorites, then they see an empty-state message explaining that no favorites have been saved yet.
- Given the user selects a movie from Favorites, when the details view opens, then the user sees that movie's details.
- Given the user removes a movie from Favorites, when they return to the Favorites view, then that movie is no longer shown.

## 6. Data

### Movie

Information shown for a movie (source of movie data is an architecture decision):

- **id** (required) — unique identifier for the movie.
- **title** (required) — movie title.
- **release year** (required, display as year; may be shown as "Unknown" if missing from source) — year the movie was released.
- **poster** (optional) — image URL; UI shows a placeholder when missing.
- **overview** (optional) — short description; UI shows "No overview available." when missing.
- **rating** (optional) — average rating score; UI shows "Not rated" when missing.

### Favorite

- **movie id** (required) — id of the favorited movie.
- **saved at** (optional) — time the movie was added to Favorites (useful for ordering; not required to display).

Favorites store references to movies. The Favorites view must be able to display the saved movies' title, year, and poster using stored movie data or by fetching movie details.

## 7. Open questions

- Which movie data source will be used for the catalog/search/details (for example, a public movie API)? This affects available fields, rating scale, and image URLs. (Architecture decision to record in `docs/architecture.md`.)
- Should the default movie list show "popular" movies, "now playing" movies, or another curated default? (Default can be "popular" unless changed.)
- Should Favorites store only movie IDs (and re-fetch details) or also store enough movie info to render the list offline after first load?
- Is there a preferred rating display format (e.g. `7.8/10`) once the data source is chosen?
- Should search trigger on submit only, or also while typing (debounced)? Submit-only is acceptable for MVP.
