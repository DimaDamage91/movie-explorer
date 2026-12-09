# Glossary

The words of the Movie Explorer domain and what they mean in this app. Use these exact words in requirements, UI texts, code, and tests.

## Terms

| Term | Meaning in this app | Not to be confused with | In code |
| --- | --- | --- | --- |
| Movie | A movie record shown in the app (title, release year, poster, overview, rating). | Favorite: a Movie that the user has saved to their Favorites list. | `Movie`, `movies` |
| Favorites | The user's personal saved-movie list (MVP: stored for the current browser/device). | Movie list: the browsable catalog/list of Movies. | `favorites` (future) |
| Favorite | A reference to a saved Movie in Favorites (by movie id). | Movie: the movie data itself. | `Favorite` (future) |
