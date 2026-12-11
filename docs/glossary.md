# Glossary

The words of the Movie Explorer domain and what they mean in this app. Use these exact words in requirements, UI texts, code, and tests.

## Terms

| Term | Meaning in this app | Not to be confused with | In code |
| --- | --- | --- | --- |
| Movie | A movie record shown in the app (title, release year, poster, optional backdrop and genres, overview, rating). | Watched movie: a Movie the user has marked as watched. | `Movie`, `movies` |
| Watchlist | The user's personal list of movies they plan to watch (MVP: stored for the current browser/device). | Watched list: the movies the user has already seen. Movie list: the browsable catalog/list of Movies. | `watchlist` (future) |
| Watched list | The user's history of movies already seen; each entry keeps the date the movie was marked as watched. | Watchlist: movies the user still plans to watch. | `watched` (future) |
| Watched movie | A reference to a Movie in the Watched list, together with the date it was marked as watched. | Movie: the movie data itself. | `WatchedMovie` (future) |
