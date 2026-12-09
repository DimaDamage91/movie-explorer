import type { Movie } from './types.ts';

export interface MovieRepository {
  listMovies(): Promise<Movie[]>;
}

const movieCatalog: Movie[] = [
  {
    id: 278,
    title: 'The Shawshank Redemption',
    releaseYear: 1994,
    posterUrl: 'https://image.tmdb.org/t/p/w342/9cqNxx0GxF0bflZmeSMuL5tnGzr.jpg',
    overview:
      'Imprisoned in the 1940s for the double murder of his wife and her lover, upstanding banker Andy Dufresne begins a new life at the Shawshank prison, where he puts his accounting skills to work for an amoral warden.',
    rating: 8.7,
  },
  {
    id: 238,
    title: 'The Godfather',
    releaseYear: 1972,
    posterUrl: 'https://image.tmdb.org/t/p/w342/3bhkrj58Vtu7enYsRolD1fZdja1.jpg',
    overview:
      'Spanning the years 1945 to 1955, a chronicle of the fictional Italian-American Corleone crime family. When organized crime family patriarch Vito Corleone barely survives an attempt on his life, his youngest son Michael steps in to take care of the would-be killers.',
    rating: 8.7,
  },
  {
    id: 155,
    title: 'The Dark Knight',
    releaseYear: 2008,
    posterUrl: 'https://image.tmdb.org/t/p/w342/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
    overview:
      'Batman raises the stakes in his war on crime. With the help of Lt. Jim Gordon and District Attorney Harvey Dent, Batman sets out to dismantle the remaining criminal organizations that plague the streets.',
    rating: 8.5,
  },
  {
    id: 27205,
    title: 'Inception',
    releaseYear: 2010,
    posterUrl: 'https://image.tmdb.org/t/p/w342/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg',
    overview:
      'Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets, is offered a chance to regain his old life as payment for a task considered to be impossible: inception.',
    rating: 8.4,
  },
  {
    id: 129,
    title: 'Spirited Away',
    releaseYear: 2001,
    posterUrl: 'https://image.tmdb.org/t/p/w342/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
    overview:
      'A young girl, Chihiro, becomes trapped in a strange new world of spirits. When her parents undergo a mysterious transformation, she must call upon the courage she never knew she had to free her family.',
    rating: 8.5,
  },
  {
    id: 680,
    title: 'Pulp Fiction',
    releaseYear: 1994,
    posterUrl: null,
    overview:
      'A burger-loving hit man, his philosophical partner, a drug-addled gangster\'s moll and a washed-up boxer converge in this sprawling, comedic crime caper.',
    rating: 8.5,
  },
];

export class LocalMovieRepository implements MovieRepository {
  async listMovies(): Promise<Movie[]> {
    return movieCatalog.map((movie) => ({ ...movie }));
  }
}
