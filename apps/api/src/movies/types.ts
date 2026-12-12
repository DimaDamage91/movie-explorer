export interface Movie {
  id: number;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  // Optional so older Watchlist/Watched snapshots stored in localStorage remain valid.
  backdropUrl?: string | null;
  overview: string;
  rating: number | null;
  // Genres are only available from the movie details endpoint, not from list responses.
  genres?: string[];
  // Runtime is only available from the movie details endpoint, in whole minutes.
  runtime?: number | null;
}

export interface MoviePage {
  movies: Movie[];
  page: number;
  totalPages: number;
}

export interface MovieListResponse {
  movies: Movie[];
  page: number;
  totalPages: number;
}

export interface MovieDetailsResponse {
  movie: Movie;
}
