import type { MovieVideo } from '../types/movie.ts';

function youtubeVideos(videos: MovieVideo[] | undefined): MovieVideo[] {
  if (!videos) return [];
  return videos.filter(
    (video) => video.site.toLowerCase() === 'youtube' && video.key.trim() !== '',
  );
}

function trailerPriority(video: MovieVideo): number {
  if (video.type === 'Trailer') return video.official ? 0 : 1;
  if (video.type === 'Teaser') return video.official ? 2 : 3;
  return 99;
}

// Official trailers first, then other trailers, then teasers. Clip-style videos
// and non-YouTube entries are ignored so unrelated videos never appear.
export function selectTrailerOptions(videos: MovieVideo[] | undefined): MovieVideo[] {
  const seen = new Set<string>();

  return youtubeVideos(videos)
    .filter((video) => video.type === 'Trailer' || video.type === 'Teaser')
    .sort((left, right) => trailerPriority(left) - trailerPriority(right))
    .filter((video) => {
      if (seen.has(video.key)) return false;
      seen.add(video.key);
      return true;
    });
}

export function selectBackgroundTrailer(videos: MovieVideo[] | undefined): MovieVideo | null {
  return selectTrailerOptions(videos)[0] ?? null;
}

// Muted, looped and chrome-free embed: the trailer only runs as a background.
export function backgroundTrailerUrl(key: string): string {
  const params = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    controls: '0',
    loop: '1',
    playlist: key,
    playsinline: '1',
    modestbranding: '1',
    rel: '0',
    iv_load_policy: '3',
    disablekb: '1',
    fs: '0',
  });

  return `https://www.youtube.com/embed/${key}?${params.toString()}`;
}
