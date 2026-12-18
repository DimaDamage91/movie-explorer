CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);

-- One row per movie per user. The primary key also guarantees that a movie is
-- never simultaneously in the Watchlist and in the Watched list.
CREATE TABLE IF NOT EXISTS library_entries (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  movie_id BIGINT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('watchlist', 'watched')),
  movie JSONB NOT NULL,
  added_at TIMESTAMPTZ NOT NULL,
  watched_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, media_type, movie_id)
);

CREATE INDEX IF NOT EXISTS library_entries_user_state_idx
  ON library_entries(user_id, state);

CREATE TABLE IF NOT EXISTS viewing_history (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  movie_id BIGINT NOT NULL,
  movie JSONB NOT NULL,
  viewed_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, media_type, movie_id, viewed_at)
);

CREATE INDEX IF NOT EXISTS viewing_history_user_viewed_at_idx
  ON viewing_history(user_id, viewed_at DESC);
