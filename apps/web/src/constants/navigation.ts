import type { CatalogCategory } from '../types/movie.ts';

// `view` stays the content currently rendered; `section` is the highlighted
// destination in the mobile bottom navigation. Home and Movies share the movie
// catalog, but Home also shows the featured trailer banner.
export type LibraryView = 'movies' | 'watchlist' | 'watched';
export type View = LibraryView;
export type Section = 'home' | 'movies' | 'animation' | 'series' | 'library';

interface SectionCopy {
  // Only Home has a standalone page title. Catalog sections are identified by
  // the descriptive heading below, so the category name is not repeated.
  title?: string;
  heading: string;
}

const SECTION_COPY: Record<Section, SectionCopy> = {
  home: { title: 'Discover movies', heading: 'Movies' },
  movies: { heading: 'Movies' },
  animation: { heading: 'Animation' },
  series: { heading: 'Series' },
  library: { heading: 'Library' },
};

export function sectionCopy(section: Section): SectionCopy {
  return SECTION_COPY[section];
}

export function catalogCategoryForSection(section: Section): CatalogCategory {
  return section === 'animation' || section === 'series' ? section : 'movies';
}
