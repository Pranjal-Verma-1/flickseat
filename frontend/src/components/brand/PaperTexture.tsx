import { cn } from '../../lib/cn';

interface PaperTextureProps {
  /** 'cream' uses warm paper beige organic sweeps; 'yellow' adds bold cinema yellow editorial wash */
  variant?: 'cream' | 'yellow';
  className?: string;
}

/**
 * Lightweight original editorial paper backdrop using clean vector curves.
 * Evokes tactile cut-paper collage layers without heavy raster assets.
 */
export function PaperTexture({ variant = 'cream', className }: PaperTextureProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none',
        className,
      )}
    >
      {variant === 'yellow' ? (
        <svg
          viewBox="0 0 1440 800"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          fill="none"
        >
          <rect width="1440" height="800" fill="#FFF43B" />
          <path
            d="M-80 120C140 60 280 210 470 155C660 100 720 -40 960 40C1200 120 1320 190 1520 90V-60H-80V120Z"
            fill="#E5DDCF"
            opacity="0.55"
          />
          <path
            d="M1500 540C1260 490 1120 690 880 620C640 550 520 740 240 690C40 655 -40 720 -100 780V860H1500V540Z"
            fill="#F5F1E9"
            opacity="0.72"
          />
          <circle cx="185" cy="430" r="145" fill="#E5DDCF" opacity="0.32" />
          <circle cx="1290" cy="310" r="190" fill="#F5F1E9" opacity="0.3" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 1440 800"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          fill="none"
        >
          <path
            d="M-60 -40H540C470 120 590 230 430 330C270 430 140 310 -60 420V-40Z"
            fill="#E5DDCF"
            opacity="0.48"
          />
          <path
            d="M1500 220C1280 180 1150 320 990 280C830 240 870 60 1060 -40H1500V220Z"
            fill="#E5DDCF"
            opacity="0.4"
          />
          <path
            d="M960 840C1010 660 1190 580 1360 640C1430 665 1480 710 1520 760V840H960Z"
            fill="#E5DDCF"
            opacity="0.45"
          />
        </svg>
      )}
    </div>
  );
}
