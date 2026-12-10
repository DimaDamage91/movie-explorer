export interface Movie {
  id: number;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  overview: string;
  rating: number | null;
}

export interface MovieListResponse {
  movies: Movie[];
}

export interface MovieDetailsResponse {
  movie: Movie;
}
