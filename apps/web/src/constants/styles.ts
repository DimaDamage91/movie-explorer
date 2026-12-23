// Shared class-name constants. Kept in one place so the visual language stays
// consistent across every page and component.
export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-graphite';

export const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
export const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
export const DANGER_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-200 transition duration-200 hover:bg-red-500/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export const ACCENT_BADGE =
  'inline-flex max-w-full items-center rounded-full border border-accent/40 bg-accent/10 px-2 py-1 text-[0.65rem] font-semibold text-accent sm:px-3 sm:text-xs';
export const NEUTRAL_BADGE =
  'inline-flex max-w-full items-center rounded-full border border-line bg-graphite-deep/80 px-2 py-1 text-[0.65rem] font-semibold text-ink sm:px-3 sm:text-xs';

export const FILTER_LABEL =
  'flex flex-col gap-1 text-[0.7rem] font-semibold tracking-[0.15em] text-muted uppercase';
export const FILTER_GROUP_LABEL = 'text-[0.7rem] font-semibold tracking-[0.15em] text-muted uppercase';
export const FILTER_INPUT = `rounded-lg border border-line bg-card px-2 py-1.5 text-sm font-medium text-ink transition duration-200 hover:border-accent/50 focus:border-accent focus:outline-none ${FOCUS_RING}`;
export const FILTER_SELECT = `dropdown-select rounded-lg border border-line bg-card px-3 py-1.5 text-sm font-medium text-ink transition duration-200 hover:border-accent/50 focus:border-accent focus:outline-none ${FOCUS_RING}`;

// Phones use two readable cards per row; tablets get three roomier cards, while
// the desktop grid and its gaps stay unchanged from 1024px upwards.
export const MOVIE_GRID =
  'mt-6 grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 md:gap-6 lg:gap-5 xl:grid-cols-4';

export const FIELD_CLASS = `w-full rounded-lg border border-line bg-graphite-deep/70 px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none ${FOCUS_RING}`;
export const LABEL_CLASS = 'flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase';
export const FIELD_ERROR_CLASS = 'text-xs font-medium normal-case text-red-300';
export const SECTION_CLASS = 'rounded-2xl border border-line/70 bg-card p-5 shadow-card sm:p-6';
