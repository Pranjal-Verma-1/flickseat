import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AuthApiError,
  createAuthClient,
  type AuthCredentialsInput,
  type AuthUser,
  type CsrfTokenPayload,
} from '../lib/authClient';
import { getApiBaseUrl } from '../lib/env';

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  sessionError: string | null;
  logoutError: string | null;
  isLoggingOut: boolean;
  registerCustomer: (input: AuthCredentialsInput) => Promise<AuthUser>;
  login: (input: AuthCredentialsInput) => Promise<AuthUser>;
  logout: () => Promise<boolean>;
  refreshSession: () => Promise<void>;
  dismissLogoutError: () => void;
  ensureCsrfToken: (signal?: AbortSignal) => Promise<CsrfTokenPayload>;
  fetchFreshCsrfToken: (signal?: AbortSignal) => Promise<CsrfTokenPayload>;
  clearCsrfToken: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useMemo(
    () => createAuthClient({ baseUrl: getApiBaseUrl() }),
    [],
  );

  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Monotonic epoch prevents older in-flight /me responses from clobbering newer login/logout state
  const authEpochRef = useRef(0);
  const meAbortRef = useRef<AbortController | null>(null);
  const logoutInFlightRef = useRef(false);

  const runSessionCheck = useCallback(async () => {
    meAbortRef.current?.abort();
    const controller = new AbortController();
    meAbortRef.current = controller;
    const requestEpoch = ++authEpochRef.current;

    try {
      const result = await client.getCurrentUser(controller.signal);
      if (authEpochRef.current !== requestEpoch) return;

      if (result.status === 'signed-in') {
        setUser(result.user);
        setStatus('signed-in');
        setSessionError(null);
      } else if (result.status === 'signed-out') {
        setUser(null);
        setStatus('signed-out');
        setSessionError(null);
      } else {
        setUser(null);
        setStatus('error');
        setSessionError(result.error.message);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (authEpochRef.current !== requestEpoch) return;
      setUser(null);
      setStatus('error');
      setSessionError(
        err instanceof AuthApiError
          ? err.message
          : 'Unable to check authentication status.',
      );
    }
  }, [client]);

  useEffect(() => {
    void runSessionCheck();
    return () => {
      meAbortRef.current?.abort();
    };
  }, [runSessionCheck]);

  const registerCustomer = useCallback(
    async (input: AuthCredentialsInput): Promise<AuthUser> => {
      return client.registerCustomer(input);
    },
    [client],
  );

  const login = useCallback(
    async (input: AuthCredentialsInput): Promise<AuthUser> => {
      // Cancel any older startup /me call and advance epoch before mutating session
      meAbortRef.current?.abort();
      const loginEpoch = ++authEpochRef.current;

      const authenticatedUser = await client.login(input);

      if (authEpochRef.current === loginEpoch) {
        setUser(authenticatedUser);
        setStatus('signed-in');
        setSessionError(null);
        setLogoutError(null);
      }

      return authenticatedUser;
    },
    [client],
  );

  const logout = useCallback(async (): Promise<boolean> => {
    if (logoutInFlightRef.current) return false;
    logoutInFlightRef.current = true;
    setIsLoggingOut(true);
    setLogoutError(null);

    meAbortRef.current?.abort();
    const logoutEpoch = ++authEpochRef.current;

    try {
      await client.logout();
      if (authEpochRef.current === logoutEpoch) {
        setUser(null);
        setStatus('signed-out');
        setSessionError(null);
        setLogoutError(null);
      }
      return true;
    } catch (err) {
      if (authEpochRef.current === logoutEpoch) {
        setLogoutError(
          err instanceof AuthApiError
            ? err.message
            : 'Unable to sign out cleanly. Please try again.',
        );
      }
      return false;
    } finally {
      logoutInFlightRef.current = false;
      setIsLoggingOut(false);
    }
  }, [client]);

  const dismissLogoutError = useCallback(() => {
    setLogoutError(null);
  }, []);

  const ensureCsrfToken = useCallback(
    (signal?: AbortSignal) => client.ensureCsrfToken(signal),
    [client],
  );

  const fetchFreshCsrfToken = useCallback(
    (signal?: AbortSignal) => client.fetchFreshCsrfToken(signal),
    [client],
  );

  const clearCsrfToken = useCallback(() => {
    client.clearCsrfToken();
  }, [client]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionError,
      logoutError,
      isLoggingOut,
      registerCustomer,
      login,
      logout,
      refreshSession: runSessionCheck,
      dismissLogoutError,
      ensureCsrfToken,
      fetchFreshCsrfToken,
      clearCsrfToken,
    }),
    [
      status,
      user,
      sessionError,
      logoutError,
      isLoggingOut,
      registerCustomer,
      login,
      logout,
      runSessionCheck,
      dismissLogoutError,
      ensureCsrfToken,
      fetchFreshCsrfToken,
      clearCsrfToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>.');
  }
  return ctx;
}
