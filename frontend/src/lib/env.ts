const DEFAULT_API_BASE_URL = 'http://localhost:8080';

export function getApiBaseUrl(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const configured = env?.VITE_API_BASE_URL;
  if (typeof configured === 'string') {
    const trimmed = configured.trim();
    if (trimmed === '/' || trimmed === 'same-origin') {
      return '';
    }
    if (trimmed.length > 0) {
      return trimmed.replace(/\/+$/, '');
    }
  }
  return DEFAULT_API_BASE_URL;
}
