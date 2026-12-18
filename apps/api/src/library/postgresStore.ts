import type { QueryResultRow } from 'pg';
import { query } from '../db.ts';
import type { MediaType } from '../movies/types.ts';
import type {
  HistoryEntry,
  LibraryData,
  LibraryStore,
  WatchlistEntry,
  WatchedEntry,
} from './types.ts';

interface EntryRow extends QueryResultRow {
  media_type: MediaType;
  movie_id: string | number;
  state: 'watchlist' | 'watched';
  movie: unknown;
  added_at: Date | string;
  watched_at: Date | string | null;
}

interface HistoryRow extends QueryResultRow {
  media_type: MediaType;
  movie_id: string | number;
  movie: unknown;
  viewed_at: Date | string;
}

function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

function movieFrom(row: EntryRow | HistoryRow) {
  return row.movie as WatchlistEntry['movie'];
}

function entryKey(mediaType: MediaType, movieId: number): string {
  return `${mediaType}:${movieId}`;
}

export class PostgresLibraryStore implements LibraryStore {
  async list(userId: number): Promise<LibraryData> {
    const entries = await query<EntryRow>(
      `SELECT media_type, movie_id, state, movie, added_at, watched_at
       FROM library_entries WHERE user_id = $1`,
      [userId],
    );
    const history = await query<HistoryRow>(
      `SELECT media_type, movie_id, movie, viewed_at
       FROM viewing_history WHERE user_id = $1
       ORDER BY viewed_at DESC LIMIT 100`,
      [userId],
    );

    const watchlist: WatchlistEntry[] = [];
    const watched: WatchedEntry[] = [];

    for (const row of entries.rows) {
      const movieId = Number(row.movie_id);
      const movie = movieFrom(row);
      if (row.state === 'watchlist') {
        watchlist.push({ movieId, addedAt: iso(row.added_at), movie });
      } else if (row.watched_at !== null) {
        watched.push({ movieId, watchedAt: iso(row.watched_at), movie });
      }
    }

    watchlist.sort((a, b) => Date.parse(a.addedAt) - Date.parse(b.addedAt));
    watched.sort((a, b) => Date.parse(a.watchedAt) - Date.parse(b.watchedAt));

    return {
      watchlist,
      watched,
      history: history.rows.map((row) => ({
        movieId: Number(row.movie_id),
        viewedAt: iso(row.viewed_at),
        movie: movieFrom(row),
      })),
    };
  }

  async upsertWatchlist(userId: number, entry: WatchlistEntry): Promise<WatchlistEntry> {
    await query(
      `INSERT INTO library_entries (user_id, media_type, movie_id, state, movie, added_at)
       VALUES ($1, $2, $3, 'watchlist', $4, $5)
       ON CONFLICT (user_id, media_type, movie_id) DO UPDATE
       SET state = 'watchlist', movie = EXCLUDED.movie, added_at = EXCLUDED.added_at,
           watched_at = NULL`,
      [userId, entry.movie.mediaType ?? 'movie', entry.movieId, entry.movie, entry.addedAt],
    );
    return entry;
  }

  async removeWatchlist(userId: number, mediaType: MediaType, movieId: number): Promise<boolean> {
    const result = await query(
      `DELETE FROM library_entries
       WHERE user_id = $1 AND media_type = $2 AND movie_id = $3 AND state = 'watchlist'`,
      [userId, mediaType, movieId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async markWatched(userId: number, movie: WatchlistEntry['movie'], watchedAt: string): Promise<WatchedEntry> {
    await query(
      `INSERT INTO library_entries
         (user_id, media_type, movie_id, state, movie, added_at, watched_at)
       VALUES ($1, $2, $3, 'watched', $4, $5, $5)
       ON CONFLICT (user_id, media_type, movie_id) DO UPDATE
       SET state = 'watched', movie = EXCLUDED.movie, watched_at = EXCLUDED.watched_at`,
      [userId, movie.mediaType ?? 'movie', movie.id, movie, watchedAt],
    );
    return { movieId: movie.id, watchedAt, movie };
  }

  async removeWatched(userId: number, mediaType: MediaType, movieId: number): Promise<boolean> {
    const result = await query(
      `DELETE FROM library_entries
       WHERE user_id = $1 AND media_type = $2 AND movie_id = $3 AND state = 'watched'`,
      [userId, mediaType, movieId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async addHistory(userId: number, entry: HistoryEntry): Promise<HistoryEntry> {
    await query(
      `INSERT INTO viewing_history (user_id, media_type, movie_id, movie, viewed_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, media_type, movie_id, viewed_at) DO NOTHING`,
      [userId, entry.movie.mediaType ?? 'movie', entry.movieId, entry.movie, entry.viewedAt],
    );
    return entry;
  }

  async import(userId: number, data: LibraryData): Promise<void> {
    const watchlist = new Map<string, WatchlistEntry>();
    for (const entry of data.watchlist) {
      watchlist.set(entryKey(entry.movie.mediaType ?? 'movie', entry.movieId), entry);
    }
    const watched = new Map<string, WatchedEntry>();
    for (const entry of data.watched) {
      watched.set(entryKey(entry.movie.mediaType ?? 'movie', entry.movieId), entry);
    }
    const history = new Map<string, HistoryEntry>();
    for (const entry of data.history) {
      history.set(
        `${entryKey(entry.movie.mediaType ?? 'movie', entry.movieId)}:${entry.viewedAt}`,
        entry,
      );
    }

    for (const entry of watchlist.values()) {
      await query(
        `INSERT INTO library_entries (user_id, media_type, movie_id, state, movie, added_at)
         VALUES ($1, $2, $3, 'watchlist', $4, $5)
         ON CONFLICT (user_id, media_type, movie_id) DO NOTHING`,
        [userId, entry.movie.mediaType ?? 'movie', entry.movieId, entry.movie, entry.addedAt],
      );
    }
    for (const entry of watched.values()) {
      await query(
        `INSERT INTO library_entries
           (user_id, media_type, movie_id, state, movie, added_at, watched_at)
         VALUES ($1, $2, $3, 'watched', $4, $5, $5)
         ON CONFLICT (user_id, media_type, movie_id) DO NOTHING`,
        [userId, entry.movie.mediaType ?? 'movie', entry.movieId, entry.movie, entry.watchedAt],
      );
    }
    for (const entry of history.values()) {
      await this.addHistory(userId, entry);
    }
  }
}
