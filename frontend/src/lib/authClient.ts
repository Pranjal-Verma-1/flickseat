export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface CsrfTokenPayload {
  token: string;
  headerName: string;
  parameterName: string;
}

export interface ProblemDetailPayload {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errorCode?: string;
  errors?: Record<string, string>;
}

export type AuthErrorCode =
  | 'EMAIL_ALREADY_REGISTERED'
  | 'INVALID_CREDENTIALS'
  | 'AUTHENTICATION_REQUIRED'
  | 'CSRF_TOKEN_INVALID'
  | 'VALIDATION_FAILED'
  | 'ACCESS_DENIED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'UNKNOWN_ERROR';

export class AuthApiError extends Error {
  readonly code: AuthErrorCode;
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    code: AuthErrorCode,
    message: string,
    status: number,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export type AuthSessionCheckResult =
  | { status: 'signed-in'; user: AuthUser }
  | { status: 'signed-out' }
  | { status: 'error'; error: AuthApiError };

export interface AuthCredentialsInput {
  email: string;
  password: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface AuthClientOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
}

function normalizeBaseUrl(baseUrl?: string): string {
  if (baseUrl === undefined) return 'http://localhost:8080';
  const candidate = baseUrl.trim();
  if (candidate === '' || candidate === '/' || candidate === 'same-origin') return '';
  return candidate.replace(/\/+$/, '');
}

function isValidAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AuthUser>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.email === 'string' &&
    candidate.email.length > 0 &&
    (candidate.role === 'CUSTOMER' || candidate.role === 'ADMIN') &&
    typeof candidate.createdAt === 'string'
  );
}

function isValidCsrfPayload(value: unknown): value is CsrfTokenPayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CsrfTokenPayload>;
  return (
    typeof candidate.token === 'string' &&
    candidate.token.length > 0 &&
    typeof candidate.headerName === 'string' &&
    candidate.headerName.length > 0 &&
    typeof candidate.parameterName === 'string'
  );
}

function mapProblemCode(status: number, problem?: ProblemDetailPayload): AuthErrorCode {
  const rawCode = problem?.errorCode;
  if (rawCode === 'EMAIL_ALREADY_REGISTERED') return 'EMAIL_ALREADY_REGISTERED';
  if (rawCode === 'INVALID_CREDENTIALS') return 'INVALID_CREDENTIALS';
  if (rawCode === 'AUTHENTICATION_REQUIRED') return 'AUTHENTICATION_REQUIRED';
  if (rawCode === 'CSRF_TOKEN_INVALID') return 'CSRF_TOKEN_INVALID';
  if (rawCode === 'VALIDATION_FAILED') return 'VALIDATION_FAILED';
  if (rawCode === 'ACCESS_DENIED') return 'ACCESS_DENIED';
  if (status >= 500) return 'SERVER_ERROR';
  if (status === 401) return 'INVALID_CREDENTIALS';
  if (status === 409) return 'EMAIL_ALREADY_REGISTERED';
  if (status === 403) return 'ACCESS_DENIED';
  return 'UNKNOWN_ERROR';
}

async function parseErrorResponse(response: Response): Promise<AuthApiError> {
  let problem: ProblemDetailPayload | undefined;
  try {
    const text = await response.text();
    if (text.trim().length > 0) {
      problem = JSON.parse(text) as ProblemDetailPayload;
    }
  } catch {
    // Response was not JSON; map using HTTP status
  }

  const code = mapProblemCode(response.status, problem);
  const defaultMessages: Record<AuthErrorCode, string> = {
    EMAIL_ALREADY_REGISTERED: 'An account with this email already exists.',
    INVALID_CREDENTIALS: 'Invalid email or password.',
    AUTHENTICATION_REQUIRED: 'Please sign in to continue.',
    CSRF_TOKEN_INVALID: 'Security token expired. Please try again.',
    VALIDATION_FAILED: 'Please check the highlighted fields and try again.',
    ACCESS_DENIED: 'You do not have permission to perform this action.',
    NETWORK_ERROR: 'Unable to reach the FlickSeat server.',
    SERVER_ERROR: 'The FlickSeat server encountered an unexpected error. Please try again.',
    UNKNOWN_ERROR: 'Request could not be completed.',
  };

  return new AuthApiError(
    code,
    problem?.detail?.trim() || defaultMessages[code],
    response.status,
    problem?.errors,
  );
}

export function createAuthClient(options: AuthClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike =
    options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  // Strictly kept in memory; never persisted in localStorage or sessionStorage
  let csrfState: CsrfTokenPayload | null = null;
  let csrfInFlight: Promise<CsrfTokenPayload> | null = null;

  function clearCsrfToken(): void {
    csrfState = null;
  }

  async function fetchFreshCsrfToken(signal?: AbortSignal): Promise<CsrfTokenPayload> {
    if (csrfInFlight) {
      return csrfInFlight;
    }

    csrfInFlight = (async () => {
      let response: Response;
      try {
        response = await fetchFn(`${baseUrl}/api/v1/auth/csrf`, {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
          signal,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        throw new AuthApiError(
          'NETWORK_ERROR',
          'Unable to reach the FlickSeat server. Check if the backend is running.',
          0,
        );
      }

      if (!response.ok) {
        throw await parseErrorResponse(response);
      }

      const data = (await response.json()) as unknown;
      if (!isValidCsrfPayload(data)) {
        throw new AuthApiError(
          'SERVER_ERROR',
          'Unexpected CSRF payload returned by the server.',
          response.status,
        );
      }

      csrfState = data;
      return data;
    })();

    try {
      return await csrfInFlight;
    } finally {
      csrfInFlight = null;
    }
  }

  async function ensureCsrfToken(signal?: AbortSignal): Promise<CsrfTokenPayload> {
    if (csrfState) {
      return csrfState;
    }
    return fetchFreshCsrfToken(signal);
  }

  async function registerCustomer(
    input: AuthCredentialsInput,
  ): Promise<AuthUser> {
    const csrf = await ensureCsrfToken();

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify({
          email: input.email.trim(),
          password: input.password,
        }),
      });
    } catch {
      throw new AuthApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server while creating your account.',
        0,
      );
    }

    if (!response.ok) {
      const error = await parseErrorResponse(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        clearCsrfToken();
      }
      throw error;
    }

    const data = (await response.json()) as unknown;
    if (!isValidAuthUser(data)) {
      throw new AuthApiError(
        'SERVER_ERROR',
        'Unexpected account response received from the server.',
        response.status,
      );
    }
    return data;
  }

  async function login(input: AuthCredentialsInput): Promise<AuthUser> {
    const csrf = await ensureCsrfToken();

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify({
          email: input.email.trim(),
          password: input.password,
        }),
      });
    } catch {
      throw new AuthApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server while signing in.',
        0,
      );
    }

    if (!response.ok) {
      const error = await parseErrorResponse(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        clearCsrfToken();
      }
      throw error;
    }

    const data = (await response.json()) as unknown;
    if (!isValidAuthUser(data)) {
      throw new AuthApiError(
        'SERVER_ERROR',
        'Unexpected login response received from the server.',
        response.status,
      );
    }

    // Backend rotates session ID and CSRF token on authentication;
    // discard pre-login token and immediately refresh against the new session.
    clearCsrfToken();
    try {
      await fetchFreshCsrfToken();
    } catch {
      // Leave null so next mutation fetches cleanly if refresh hiccuped
    }

    return data;
  }

  async function getCurrentUser(signal?: AbortSignal): Promise<AuthSessionCheckResult> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/auth/me`, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      return {
        status: 'error',
        error: new AuthApiError(
          'NETWORK_ERROR',
          'FlickSeat authentication service is currently unreachable.',
          0,
        ),
      };
    }

    if (response.status === 401) {
      return { status: 'signed-out' };
    }

    if (!response.ok) {
      return {
        status: 'error',
        error: await parseErrorResponse(response),
      };
    }

    const data = (await response.json()) as unknown;
    if (!isValidAuthUser(data)) {
      return {
        status: 'error',
        error: new AuthApiError(
          'SERVER_ERROR',
          'Unexpected session profile received from the server.',
          response.status,
        ),
      };
    }

    return { status: 'signed-in', user: data };
  }

  async function logout(): Promise<void> {
    const csrf = await ensureCsrfToken();

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          [csrf.headerName]: csrf.token,
        },
      });
    } catch {
      throw new AuthApiError(
        'NETWORK_ERROR',
        'Unable to reach the server to complete sign out.',
        0,
      );
    }

    if (response.status === 204) {
      clearCsrfToken();
      return;
    }

    const error = await parseErrorResponse(response);
    if (error.code === 'CSRF_TOKEN_INVALID') {
      clearCsrfToken();
    }
    throw error;
  }

  return {
    getCachedCsrfToken: () => csrfState,
    ensureCsrfToken,
    clearCsrfToken,
    fetchFreshCsrfToken,
    registerCustomer,
    login,
    getCurrentUser,
    logout,
  };
}
