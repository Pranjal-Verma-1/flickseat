import { Film } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveMoviePosterUrl } from '../../lib/moviePosters';

interface MoviePosterProps {
  src?: string | null;
  slug?: string;
  alt: string;
  title: string;
  eager?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Consistent 2:3 movie poster with deterministic local original artwork resolution
 * and graceful editorial fallback on unknown films or image load errors.
 * Prevents layout shift (CLS) by reserving the 2:3 aspect box before load.
 */
export function MoviePoster({
  src,
  slug,
  alt,
  title,
  eager = false,
  compact = false,
  className = '',
}: MoviePosterProps) {
  const resolvedSrc = resolveMoviePosterUrl(slug, src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const showFallback = failed || !resolvedSrc;

  if (showFallback) {
    if (compact) {
      return (
        <div
          role="img"
          aria-label={alt || `${title} poster`}
          className={`flex w-full aspect-[2/3] items-center justify-center bg-[#202020] text-[#FFF43B] ${className}`}
        >
          <Film className="h-5 w-5" aria-hidden="true" />
        </div>
      );
    }

    return (
      <div
        role="img"
        aria-label={alt || `${title} poster unavailable`}
        className={`flex w-full aspect-[2/3] flex-col items-center justify-center gap-3 bg-[#202020] p-5 text-center text-[#F5F1E9] ${className}`}
      >
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#FFF43B]/40 bg-[#FFF43B]/15 text-[#FFF43B]">
          <Film className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-extrabold leading-snug tracking-tight text-[#F5F1E9] line-clamp-3">
          {title}
        </p>
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5F1E9]/55">
          Poster unavailable
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt || `${title} poster`}
      width={600}
      height={900}
      loading={eager ? 'eager' : 'lazy'}
      decoding={eager ? 'sync' : 'async'}
      fetchPriority={eager ? 'high' : undefined}
      onError={() => setFailed(true)}
      className={`block w-full aspect-[2/3] object-cover bg-[#202020] ${className}`}
    />
  );
}
