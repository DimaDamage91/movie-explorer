// Deterministic TMDB-shaped data for the Playwright suite. It mirrors the fields
// the backend reads, so the real TmdbMovieRepository is exercised end to end
// without any external network calls.

export interface TmdbFixtureMovie {
  id: number;
  title: string;
  release_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;
  popularity: number;
  runtime: number;
  genres: { id: number; name: string }[];
  // Readable production country names. Defaults to the USA when omitted.
  productionCountries?: string[];
  // Origin countries, used by TMDB Discover's with_origin_country filter.
  // Defaults to productionCountries when omitted.
  originCountries?: string[];
  // A YouTube key for the trailer; null explicitly means "no trailer".
  trailerKey?: string | null;
  director?: string;
  cast?: string[];
}

// TV responses use name/first_air_date/episode_run_time instead of the movie
// fields, and created_by where movie credits have a Director crew member.
export interface TmdbFixtureTv {
  id: number;
  name: string;
  first_air_date: string;
  episode_run_time: number[];
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;
  popularity: number;
  genres: { id: number; name: string }[];
  productionCountries?: string[];
  originCountries?: string[];
  trailerKey?: string | null;
  createdBy?: string[];
  cast?: string[];
}

export const fixtureMovies: TmdbFixtureMovie[] = [
  {
    id: 278,
    title: 'The Shawshank Redemption',
    release_date: '1994-09-23',
    poster_path: '/posters/278.jpg',
    backdrop_path: '/backdrops/278.jpg',
    overview:
      'Imprisoned in the 1940s for the double murder of his wife and her lover, upstanding banker Andy Dufresne begins a new life at the Shawshank prison.',
    vote_average: 8.7,
    popularity: 950,
    runtime: 142,
    genres: [{ id: 18, name: 'Drama' }],
    productionCountries: ['United States of America'],
    trailerKey: null,
  },
  {
    id: 238,
    title: 'The Godfather',
    release_date: '1972-03-14',
    poster_path: '/posters/238.jpg',
    backdrop_path: '/backdrops/238.jpg',
    overview:
      'Spanning the years 1945 to 1955, a chronicle of the fictional Italian-American Corleone crime family.',
    vote_average: 8.7,
    popularity: 910,
    runtime: 175,
    genres: [{ id: 18, name: 'Drama' }, { id: 80, name: 'Crime' }],
  },
  {
    id: 155,
    title: 'The Dark Knight',
    release_date: '2008-07-16',
    poster_path: '/posters/155.jpg',
    backdrop_path: '/backdrops/155.jpg',
    overview:
      'Batman raises the stakes in his war on crime. With the help of Lt. Jim Gordon and District Attorney Harvey Dent, Batman sets out to dismantle the remaining criminal organizations that plague the streets.',
    vote_average: 8.5,
    popularity: 870,
    runtime: 152,
    director: 'Christopher Nolan',
    cast: [
      'Christian Bale',
      'Heath Ledger',
      'Aaron Eckhart',
      'Michael Caine',
      'Maggie Gyllenhaal',
      'Gary Oldman',
    ],
    genres: [
      { id: 28, name: 'Action' },
      { id: 80, name: 'Crime' },
      { id: 18, name: 'Drama' },
    ],
    productionCountries: ['United States of America', 'United Kingdom'],
    originCountries: ['United States of America'],
    trailerKey: 'dark-knight-trailer',
  },
  {
    id: 27205,
    title: 'Inception',
    release_date: '2010-07-16',
    poster_path: '/posters/27205.jpg',
    backdrop_path: '/backdrops/27205.jpg',
    overview: 'Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets.',
    vote_average: 8.4,
    popularity: 830,
    runtime: 148,
    genres: [{ id: 878, name: 'Science Fiction' }],
    productionCountries: ['United States of America', 'United Kingdom'],
    originCountries: ['United States of America'],
    trailerKey: 'inception-trailer',
  },
  {
    id: 129,
    title: 'Spirited Away',
    release_date: '2001-07-20',
    poster_path: '/posters/129.jpg',
    backdrop_path: '/backdrops/129.jpg',
    overview: 'A young girl, Chihiro, becomes trapped in a strange new world of spirits.',
    vote_average: 8.5,
    popularity: 790,
    runtime: 125,
    genres: [{ id: 16, name: 'Animation' }, { id: 14, name: 'Fantasy' }],
    productionCountries: ['Japan'],
  },
  {
    id: 680,
    title: 'Pulp Fiction',
    release_date: '1994-09-10',
    poster_path: null,
    backdrop_path: null,
    overview: 'A burger-loving hit man and his philosophical partner converge in this sprawling crime caper.',
    vote_average: 8.5,
    popularity: 750,
    runtime: 154,
    genres: [{ id: 80, name: 'Crime' }],
  },
  {
    id: 603,
    title: 'The Matrix',
    release_date: '1999-03-31',
    poster_path: '/posters/603.jpg',
    backdrop_path: '/backdrops/603.jpg',
    overview:
      'A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.',
    vote_average: 8.2,
    popularity: 710,
    runtime: 136,
    director: 'Lana Wachowski, Lilly Wachowski',
    cast: [
      'Keanu Reeves',
      'Laurence Fishburne',
      'Carrie-Anne Moss',
      'Hugo Weaving',
      'Joe Pantoliano',
    ],
    genres: [{ id: 878, name: 'Science Fiction' }],
  },
  {
    id: 13,
    title: 'Forrest Gump',
    release_date: '1994-07-06',
    poster_path: '/posters/13.jpg',
    backdrop_path: '/backdrops/13.jpg',
    overview: 'A man with a low IQ has accomplished great things in his life and been present during significant historic events.',
    vote_average: 8.5,
    popularity: 670,
    runtime: 142,
    genres: [{ id: 18, name: 'Drama' }],
  },
  {
    id: 157336,
    title: 'Interstellar',
    release_date: '2014-11-05',
    poster_path: '/posters/157336.jpg',
    backdrop_path: '/backdrops/157336.jpg',
    overview: 'A group of explorers make use of a newly discovered wormhole to surpass the limitations on human space travel.',
    vote_average: 8.5,
    popularity: 630,
    runtime: 169,
    genres: [{ id: 878, name: 'Science Fiction' }],
  },
  {
    id: 120,
    title: 'The Lord of the Rings: The Fellowship of the Ring',
    release_date: '2001-12-18',
    poster_path: '/posters/120.jpg',
    backdrop_path: '/backdrops/120.jpg',
    overview: 'Young hobbit Frodo Baggins must leave his home in order to keep a mysterious ring from falling into the hands of its evil creator.',
    vote_average: 8.4,
    popularity: 590,
    runtime: 179,
    genres: [{ id: 12, name: 'Adventure' }, { id: 14, name: 'Fantasy' }],
  },
  {
    id: 496243,
    title: 'Parasite',
    release_date: '2019-05-30',
    poster_path: '/posters/496243.jpg',
    backdrop_path: '/backdrops/496243.jpg',
    overview: 'All unemployed, Ki-taek and his family take peculiar interest in the wealthy Park family.',
    vote_average: 8.5,
    popularity: 550,
    runtime: 133,
    genres: [{ id: 18, name: 'Drama' }, { id: 53, name: 'Thriller' }],
    productionCountries: ['South Korea'],
  },
  {
    id: 76341,
    title: 'Mad Max: Fury Road',
    release_date: '2015-05-13',
    poster_path: '/posters/76341.jpg',
    backdrop_path: '/backdrops/76341.jpg',
    overview: 'In a post-apocalyptic wasteland, Max teams up with a mysterious woman, Furiosa.',
    vote_average: 7.6,
    popularity: 510,
    runtime: 120,
    genres: [{ id: 28, name: 'Action' }],
  },
  {
    id: 862,
    title: 'Toy Story',
    release_date: '1995-11-22',
    poster_path: '/posters/862.jpg',
    backdrop_path: '/backdrops/862.jpg',
    overview: "Led by Woody, Andy's toys live happily in his room until Andy's birthday brings Buzz Lightyear onto the scene.",
    vote_average: 8.0,
    popularity: 470,
    runtime: 81,
    genres: [{ id: 16, name: 'Animation' }],
  },
  {
    id: 597,
    title: 'Titanic',
    release_date: '1997-11-18',
    poster_path: '/posters/597.jpg',
    backdrop_path: '/backdrops/597.jpg',
    overview: 'A seventeen-year-old aristocrat falls in love with a kind but poor artist aboard the ill-fated R.M.S. Titanic.',
    vote_average: 7.9,
    popularity: 430,
    runtime: 194,
    genres: [{ id: 18, name: 'Drama' }, { id: 10749, name: 'Romance' }],
  },
  {
    id: 348,
    title: 'Alien',
    release_date: '1979-05-25',
    poster_path: '/posters/348.jpg',
    backdrop_path: '/backdrops/348.jpg',
    overview: 'During its return to Earth, the commercial spaceship Nostromo intercepts a distress signal from a distant planet.',
    vote_average: 8.2,
    popularity: 390,
    runtime: 117,
    genres: [{ id: 27, name: 'Horror' }, { id: 878, name: 'Science Fiction' }],
  },
  {
    id: 419430,
    title: 'Get Out',
    release_date: '2017-02-24',
    poster_path: '/posters/419430.jpg',
    backdrop_path: '/backdrops/419430.jpg',
    overview: 'Chris and his girlfriend Rose go upstate to visit her parents for the weekend.',
    vote_average: 7.6,
    popularity: 350,
    runtime: 104,
    genres: [{ id: 27, name: 'Horror' }, { id: 53, name: 'Thriller' }],
  },
  {
    id: 120467,
    title: 'The Grand Budapest Hotel',
    release_date: '2014-02-26',
    poster_path: '/posters/120467.jpg',
    backdrop_path: '/backdrops/120467.jpg',
    overview: 'A legendary concierge at a famous European hotel between the wars and his friendship with a young employee.',
    vote_average: 8.1,
    popularity: 310,
    runtime: 99,
    genres: [{ id: 35, name: 'Comedy' }, { id: 18, name: 'Drama' }],
  },
  {
    id: 313369,
    title: 'La La Land',
    release_date: '2016-12-09',
    poster_path: '/posters/313369.jpg',
    backdrop_path: '/backdrops/313369.jpg',
    overview: 'Mia, an aspiring actress, and Sebastian, a jazz musician, navigate love and success in Los Angeles.',
    vote_average: 7.9,
    popularity: 270,
    runtime: 128,
    genres: [{ id: 35, name: 'Comedy' }, { id: 18, name: 'Drama' }],
  },
  {
    id: 98,
    title: 'Gladiator',
    release_date: '2000-05-04',
    poster_path: '/posters/98.jpg',
    backdrop_path: '/backdrops/98.jpg',
    overview: 'After the death of Emperor Marcus Aurelius, his devious son takes power and demotes Maximus.',
    vote_average: 8.2,
    popularity: 230,
    runtime: 155,
    genres: [{ id: 28, name: 'Action' }],
  },
  {
    id: 545611,
    title: 'Everything Everywhere All at Once',
    release_date: '2022-03-24',
    poster_path: '/posters/545611.jpg',
    backdrop_path: '/backdrops/545611.jpg',
    overview: 'An aging Chinese immigrant is swept up in an insane adventure through the multiverse.',
    vote_average: 7.7,
    popularity: 190,
    runtime: 139,
    genres: [{ id: 878, name: 'Science Fiction' }],
  },
  {
    id: 693134,
    title: 'Dune: Part Two',
    release_date: '2024-02-27',
    poster_path: '/posters/693134.jpg',
    backdrop_path: '/backdrops/693134.jpg',
    overview: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
    vote_average: 8.2,
    popularity: 150,
    runtime: 166,
    genres: [{ id: 878, name: 'Science Fiction' }],
  },
  {
    id: 872585,
    title: 'Oppenheimer',
    release_date: '2023-07-19',
    poster_path: '/posters/872585.jpg',
    backdrop_path: '/backdrops/872585.jpg',
    overview: 'The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb.',
    vote_average: 8.1,
    popularity: 110,
    runtime: 181,
    genres: [{ id: 18, name: 'Drama' }],
  },
  {
    id: 346698,
    title: 'Barbie',
    release_date: '2023-07-19',
    poster_path: '/posters/346698.jpg',
    backdrop_path: '/backdrops/346698.jpg',
    overview: 'Barbie and Ken are having the time of their lives in the colorful and seemingly perfect world of Barbie Land.',
    vote_average: 7.0,
    popularity: 70,
    runtime: 114,
    genres: [{ id: 35, name: 'Comedy' }],
  },
];

// TMDB's /discover/movie?with_genres=16 catalog. It reuses the animated movies
// from the popular fixtures and adds one more so the Animation section has its
// own, clearly animated page.
export const animationFixtureMovies: TmdbFixtureMovie[] = [
  ...fixtureMovies.filter((movie) => movie.genres.some((genre) => genre.id === 16)),
  {
    id: 12,
    title: 'Up',
    release_date: '2009-05-29',
    poster_path: '/posters/12.jpg',
    backdrop_path: '/backdrops/12.jpg',
    overview: 'An elderly widower floats away on a balloon adventure.',
    vote_average: 8.3,
    popularity: 200,
    runtime: 96,
    genres: [{ id: 16, name: 'Animation' }, { id: 12, name: 'Adventure' }],
    productionCountries: ['United States of America'],
    trailerKey: 'up-trailer',
  },
].sort((left, right) => right.popularity - left.popularity);

// TV ids are deliberately different from every movie id above, even though
// real TMDB movie and tv ids can overlap.
export const fixtureTvShows: TmdbFixtureTv[] = [
  {
    id: 1396,
    name: 'Breaking Bad',
    first_air_date: '2008-01-20',
    episode_run_time: [49],
    poster_path: '/posters/tv-1396.jpg',
    backdrop_path: '/backdrops/tv-1396.jpg',
    overview: 'A chemistry teacher turns to making meth after a diagnosis.',
    vote_average: 8.9,
    popularity: 350,
    genres: [{ id: 18, name: 'Drama' }, { id: 80, name: 'Crime' }],
    productionCountries: ['United States of America'],
    trailerKey: 'breaking-bad-trailer',
    createdBy: ['Vince Gilligan'],
    cast: ['Bryan Cranston', 'Aaron Paul', 'Anna Gunn', 'Bob Odenkirk', 'Dean Norris'],
  },
  {
    id: 66732,
    name: 'Stranger Things',
    first_air_date: '2016-07-15',
    episode_run_time: [51],
    poster_path: '/posters/tv-66732.jpg',
    backdrop_path: '/backdrops/tv-66732.jpg',
    overview: 'Children uncover a secret in their small town.',
    vote_average: 8.7,
    popularity: 320,
    genres: [
      { id: 878, name: 'Science Fiction' },
      { id: 18, name: 'Drama' },
      { id: 14, name: 'Fantasy' },
    ],
    productionCountries: ['United States of America'],
    trailerKey: 'stranger-things-trailer',
    createdBy: ['Matt Duffer', 'Ross Duffer'],
    cast: ['Millie Bobby Brown', 'Finn Wolfhard', 'Winona Ryder', 'David Harbour', 'Joe Keery'],
  },
  {
    id: 65494,
    name: 'The Crown',
    first_air_date: '2016-11-04',
    episode_run_time: [58],
    poster_path: '/posters/tv-65494.jpg',
    backdrop_path: '/backdrops/tv-65494.jpg',
    overview: 'The reign of Queen Elizabeth II and the political events that shaped her.',
    vote_average: 8.6,
    popularity: 300,
    genres: [{ id: 18, name: 'Drama' }],
    productionCountries: ['United Kingdom'],
    originCountries: ['United Kingdom'],
    trailerKey: null,
    createdBy: ['Peter Morgan'],
    cast: ['Claire Foy', 'Matt Smith', 'Vanessa Kirby', 'Jeremy Northam'],
  },
  {
    id: 70523,
    name: 'Dark',
    first_air_date: '2017-12-01',
    episode_run_time: [60],
    poster_path: '/posters/tv-70523.jpg',
    backdrop_path: '/backdrops/tv-70523.jpg',
    overview: 'A missing child case in a small town exposes a time-travel mystery.',
    vote_average: 8.7,
    popularity: 280,
    genres: [{ id: 878, name: 'Science Fiction' }, { id: 99, name: 'Mystery' }],
    productionCountries: ['Germany'],
    originCountries: ['Germany'],
    trailerKey: null,
    createdBy: ['Baran bo Odar', 'Jantje Friese'],
    cast: ['Louis Hofmann', 'Oliver Masucci', 'Maja Schöne', 'Lisa Vicari'],
  },
];
