export const DEFAULT_COLD_START_NOTICE_DELAY_MS = 4500;

export const COLD_START_NOTICE_COPY = {
  badge: 'Free Demo Host · Waking Up',
  heading: 'Waking up the demo server…',
  body: 'This portfolio runs on free-tier hosting, so the first request after idle sleep can take a moment. Live listings will appear automatically as soon as the server responds.',
} as const;

export function shouldShowColdStartNotice(isLoading: boolean, hasElapsedDelay: boolean): boolean {
  return Boolean(isLoading && hasElapsedDelay);
}
