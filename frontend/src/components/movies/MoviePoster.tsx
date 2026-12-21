import { Film } from 'lucide-react';
import { useEffect, useState } from 'react';

interface MoviePosterProps {
  src: string;
  alt: string;
  title: string;
  eager?: boolean;
  className?: string;
}

/**
 * Consistent 2:3 movie poster with graceful editorial fallback on network/CDN errors.
 * Prevents layout shift (CLS) by reserving the exact 2:3 aspect ratio box before load.
 */
export function MoviePoster({
  src,
  alt,
  title,
  eager = false,
  className = '',
}: MoviePosterProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showFallback = failed || !src.trim();

  if (showFallback) {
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
      src={src}
      alt={alt}
      width={500}
      height={750}
      loading={eager ? 'eager' : 'lazy'}
      decoding={eager ? 'sync' : 'async'}
      fetchPriority={eager ? 'high' : undefined}
      onError={() => setFailed(true)}
      className={`block w-full aspect-[2/3] object-cover bg-[#202020] ${className}`}
    />
  );
}
