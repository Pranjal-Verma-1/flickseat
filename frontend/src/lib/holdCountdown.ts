/**
 * Pure countdown helpers adjusted for backend serverTime clock skew.
 * The countdown is informational only; the server remains authoritative for expiration.
 */

export function computeClockSkewMs(
  serverTimeIso?: string | null,
  clientNowMs: number = Date.now(),
): number {
  if (!serverTimeIso) return 0;
  const serverMs = Date.parse(serverTimeIso);
  if (!Number.isFinite(serverMs)) return 0;
  return serverMs - clientNowMs;
}

export function computeRemainingSeconds(
  expiresAtIso: string,
  clockSkewMs = 0,
  clientNowMs: number = Date.now(),
): number {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return 0;
  const adjustedNowMs = clientNowMs + clockSkewMs;
  const diffMs = expiresMs - adjustedNowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 1000);
}

export function formatCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
