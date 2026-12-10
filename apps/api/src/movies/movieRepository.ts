import type { Movie } from './types.ts';

export interface MovieRepository {
  listMovies(): Promise<Movie[]>;
  getMovieById(id: number): Promise<Movie | null>;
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
  {
    id: 603,
    title: 'The Matrix',
    releaseYear: 1999,
    posterUrl: 'https://image.tmdb.org/t/p/w342/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg',
    overview:
      'A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.',
    rating: 8.2,
  },
  {
    id: 13,
    title: 'Forrest Gump',
    releaseYear: 1994,
    posterUrl: 'https://image.tmdb.org/t/p/w342/arw2vcBveWOVZr6pxd9XTd1TdQa.jpg',
    overview:
      'A man with a low IQ has accomplished great things in his life and been present during significant historic events, in each case far exceeding what anyone imagined he could do.',
    rating: 8.5,
  },
  {
    id: 157336,
    title: 'Interstellar',
    releaseYear: 2014,
    posterUrl: 'https://image.tmdb.org/t/p/w342/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    overview:
      'The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel and conquer the vast distances involved in an interstellar voyage.',
    rating: 8.5,
  },
  {
    id: 120,
    title: 'The Lord of the Rings: The Fellowship of the Ring',
    releaseYear: 2001,
    posterUrl: 'https://image.tmdb.org/t/p/w342/6oom5QYQ2yQTMJIbnvbkBL9cHo6.jpg',
    overview:
      'Young hobbit Frodo Baggins, after inheriting a mysterious ring from his uncle Bilbo, must leave his home in order to keep it from falling into the hands of its evil creator.',
    rating: 8.4,
  },
  {
    id: 496243,
    title: 'Parasite',
    releaseYear: 2019,
    posterUrl: 'https://image.tmdb.org/t/p/w342/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
    overview:
      'All unemployed, Ki-taek and his family take peculiar interest in the wealthy Park family, until they get entangled in an unexpected incident.',
    rating: 8.5,
  },
  {
    id: 76341,
    title: 'Mad Max: Fury Road',
    releaseYear: 2015,
    posterUrl: 'https://image.tmdb.org/t/p/w342/8tZYtuWezp8JbcsvHYO0O46tFbo.jpg',
    overview:
      'In a post-apocalyptic wasteland, Max teams up with a mysterious woman, Furiosa, to try and survive while escaping a tyrannical warlord and his army in an armored tanker truck.',
    rating: 7.6,
  },
  {
    id: 862,
    title: 'Toy Story',
    releaseYear: 1995,
    posterUrl: 'https://image.tmdb.org/t/p/w342/uXDfjJbdP4ijW5hWSBrPrlKpxab.jpg',
    overview:
      'Led by Woody, Andy\'s toys live happily in his room until Andy\'s birthday brings Buzz Lightyear onto the scene. Afraid of losing his place in Andy\'s heart, Woody plots against Buzz.',
    rating: 8.0,
  },
  {
    id: 597,
    title: 'Titanic',
    releaseYear: 1997,
    posterUrl: 'https://image.tmdb.org/t/p/w342/9xjZS2rlVxm8SFx8kPC3aIGCOYQ.jpg',
    overview:
      'A seventeen-year-old aristocrat falls in love with a kind but poor artist aboard the luxurious, ill-fated R.M.S. Titanic.',
    rating: 7.9,
  },
  {
    id: 348,
    title: 'Alien',
    releaseYear: 1979,
    posterUrl: 'https://image.tmdb.org/t/p/w342/vfrQk5IPloGg1v9Rzbh2Eg3VGyM.jpg',
    overview:
      'During its return to Earth, the commercial spaceship Nostromo intercepts a distress signal from a distant planet. When a crew member is attacked by a mysterious life form, they soon realize that its life cycle has merely begun.',
    rating: 8.2,
  },
  {
    id: 419430,
    title: 'Get Out',
    releaseYear: 2017,
    posterUrl: 'https://image.tmdb.org/t/p/w342/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg',
    overview:
      'Chris and his girlfriend Rose go upstate to visit her parents for the weekend. At first, Chris reads the family\'s overly accommodating behavior as nervous attempts to deal with their daughter\'s interracial relationship, but as the weekend progresses, a series of disturbing discoveries lead him to a truth he never could have imagined.',
    rating: 7.6,
  },
  {
    id: 120467,
    title: 'The Grand Budapest Hotel',
    releaseYear: 2014,
    posterUrl: 'https://image.tmdb.org/t/p/w342/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',
    overview:
      'The Grand Budapest Hotel tells of a legendary concierge at a famous European hotel between the wars and his friendship with a young employee who becomes his trusted protégé.',
    rating: 8.1,
  },
  {
    id: 313369,
    title: 'La La Land',
    releaseYear: 2016,
    posterUrl: 'https://image.tmdb.org/t/p/w342/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg',
    overview:
      'Mia, an aspiring actress, serves lattes to movie stars in between auditions, and Sebastian, a jazz musician, scrapes by playing cocktail party gigs in dingy bars, but as success mounts they are faced with decisions that begin to fray the fragile fabric of their love affair.',
    rating: 7.9,
  },
  {
    id: 98,
    title: 'Gladiator',
    releaseYear: 2000,
    posterUrl: 'https://image.tmdb.org/t/p/w342/ty8TGRuvJLPUmAR1H1nRIsgwvim.jpg',
    overview:
      'After the death of Emperor Marcus Aurelius, his devious son takes power and demotes Maximus, one of Rome\'s most capable generals who eventually comes to be a gladiator.',
    rating: 8.2,
  },
  {
    id: 545611,
    title: 'Everything Everywhere All at Once',
    releaseYear: 2022,
    posterUrl: 'https://image.tmdb.org/t/p/w342/u68AjlvlutfEIcpmbYpKcdi09ut.jpg',
    overview:
      'An aging Chinese immigrant is swept up in an insane adventure, where she alone can save what\'s important to her by connecting with the lives she could have led in other universes.',
    rating: 7.7,
  },
];

export class LocalMovieRepository implements MovieRepository {
  async listMovies(): Promise<Movie[]> {
    return movieCatalog.map((movie) => ({ ...movie }));
  }

  async getMovieById(id: number): Promise<Movie | null> {
    const movie = movieCatalog.find((entry) => entry.id === id);
    return movie ? { ...movie } : null;
  }
}
