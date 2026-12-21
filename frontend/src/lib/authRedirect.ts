export function getSafeInternalRedirect(candidate: string | null | undefined): string {
  if (!candidate) return '/';
  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.startsWith('/login') ||
    trimmed.startsWith('/register')
  ) {
    return '/';
  }
  return trimmed;
}
