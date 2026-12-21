import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, createAuthClient } from '../../lib/authClient.ts';
import { getSafeInternalRedirect } from '../../lib/authRedirect.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('createAuthClient fetches CSRF, caches in memory, refreshes after login, and clears after 204 logout', async () => {
  const calls: Array<{ url: string; method: string; credentials?: RequestCredentials; headers: Headers; body?: string }> = [];
  let csrfCounter = 0;

  const client = createAuthClient({
    baseUrl: 'http://localhost:8080/',
    fetchFn: async (input, init = {}) => {
      const headers = new Headers(init.headers);
      calls.push({
        url: input,
        method: init.method ?? 'GET',
        credentials: init.credentials,
        headers,
        body: typeof init.body === 'string' ? init.body : undefined,
      });

      if (input.endsWith('/api/v1/auth/csrf')) {
        csrfCounter += 1;
        return jsonResponse(200, {
          token: `csrf-token-${csrfCounter}`,
          headerName: 'X-XSRF-TOKEN',
          parameterName: '_csrf',
        });
      }

      if (input.endsWith('/api/v1/auth/register')) {
        assert.equal(headers.get('X-XSRF-TOKEN'), 'csrf-token-1');
        return jsonResponse(201, {
          id: 'usr-1',
          email: 'patron@example.com',
          role: 'CUSTOMER',
          createdAt: '2026-12-14T10:00:00Z',
        });
      }

      if (input.endsWith('/api/v1/auth/login')) {
        return jsonResponse(200, {
          id: 'usr-1',
          email: 'patron@example.com',
          role: 'CUSTOMER',
          createdAt: '2026-12-14T10:00:00Z',
        });
      }

      if (input.endsWith('/api/v1/auth/logout')) {
        assert.equal(headers.get('X-XSRF-TOKEN'), 'csrf-token-2');
        // Ensure Response with 204 null body never triggers .json() parsing errors
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected URL: ${input}`);
    },
  });

  // Step 1: Register fetches initial CSRF token
  const created = await client.registerCustomer({
    email: '  patron@example.com  ',
    password: 'StrongPassword123',
  });
  assert.equal(created.email, 'patron@example.com');
  assert.equal(client.getCachedCsrfToken()?.token, 'csrf-token-1');
  assert.equal(JSON.parse(calls[1].body ?? '{}').email, 'patron@example.com');

  // Step 2: Login reuses csrf-token-1, then automatically refreshes to csrf-token-2
  const signedIn = await client.login({
    email: 'patron@example.com',
    password: 'StrongPassword123',
  });
  assert.equal(signedIn.role, 'CUSTOMER');
  assert.equal(client.getCachedCsrfToken()?.token, 'csrf-token-2');
  assert.equal(calls[2].headers.get('X-XSRF-TOKEN'), 'csrf-token-1');

  // Step 3: Logout consumes csrf-token-2, handles 204 cleanly, and clears cached CSRF
  await client.logout();
  assert.equal(client.getCachedCsrfToken(), null);

  // Step 4: Second login in same tab fetches fresh csrf-token-3 before POST
  await client.login({
    email: 'patron@example.com',
    password: 'StrongPassword123',
  });
  const secondLoginCall = calls.find((c, i) => i > 4 && c.url.endsWith('/api/v1/auth/login'));
  assert.ok(secondLoginCall);
  assert.equal(secondLoginCall.headers.get('X-XSRF-TOKEN'), 'csrf-token-3');
  assert.equal(client.getCachedCsrfToken()?.token, 'csrf-token-4');
  assert.ok(calls.every((c) => c.credentials === 'include'));
});

test('createAuthClient maps 409 duplicate registration, 401 invalid login, and 403 CSRF reset', async () => {
  const client = createAuthClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (input) => {
      if (input.endsWith('/api/v1/auth/csrf')) {
        return jsonResponse(200, {
          token: 'initial-csrf',
          headerName: 'X-XSRF-TOKEN',
          parameterName: '_csrf',
        });
      }
      if (input.endsWith('/api/v1/auth/register')) {
        return jsonResponse(409, {
          status: 409,
          errorCode: 'EMAIL_ALREADY_REGISTERED',
          detail: 'An account with this email already exists.',
        });
      }
      if (input.endsWith('/api/v1/auth/login')) {
        return jsonResponse(401, {
          status: 401,
          errorCode: 'INVALID_CREDENTIALS',
          detail: 'Invalid email or password.',
        });
      }
      if (input.endsWith('/api/v1/auth/logout')) {
        return jsonResponse(403, {
          status: 403,
          errorCode: 'CSRF_TOKEN_INVALID',
          detail: 'Missing or invalid CSRF token.',
        });
      }
      throw new Error(`Unexpected URL: ${input}`);
    },
  });

  await assert.rejects(
    () => client.registerCustomer({ email: 'dup@example.com', password: 'StrongPassword123' }),
    (err: unknown) =>
      err instanceof AuthApiError &&
      err.code === 'EMAIL_ALREADY_REGISTERED' &&
      err.status === 409,
  );

  await assert.rejects(
    () => client.login({ email: 'dup@example.com', password: 'WrongPassword' }),
    (err: unknown) =>
      err instanceof AuthApiError &&
      err.code === 'INVALID_CREDENTIALS' &&
      err.status === 401,
  );

  assert.equal(client.getCachedCsrfToken()?.token, 'initial-csrf');
  await assert.rejects(
    () => client.logout(),
    (err: unknown) =>
      err instanceof AuthApiError &&
      err.code === 'CSRF_TOKEN_INVALID' &&
      err.status === 403,
  );
  // Stale CSRF token cleared so a subsequent retry fetches a fresh one
  assert.equal(client.getCachedCsrfToken(), null);
});

test('getCurrentUser separates 200 signed-in, 401 signed-out, 500 server error, and network failure', async () => {
  let mode: 'ok' | 'unauth' | 'server' | 'offline' = 'ok';

  const client = createAuthClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => {
      if (mode === 'offline') {
        throw new TypeError('Failed to fetch');
      }
      if (mode === 'unauth') {
        return jsonResponse(401, {
          status: 401,
          errorCode: 'AUTHENTICATION_REQUIRED',
          detail: 'Authentication required.',
        });
      }
      if (mode === 'server') {
        return jsonResponse(503, {
          status: 503,
          detail: 'Service unavailable',
        });
      }
      return jsonResponse(200, {
        id: 'usr-admin',
        email: 'admin@example.com',
        role: 'ADMIN',
        createdAt: '2026-12-14T10:00:00Z',
      });
    },
  });

  const signedIn = await client.getCurrentUser();
  assert.equal(signedIn.status, 'signed-in');
  if (signedIn.status === 'signed-in') {
    assert.equal(signedIn.user.role, 'ADMIN');
  }

  mode = 'unauth';
  const signedOut = await client.getCurrentUser();
  assert.deepEqual(signedOut, { status: 'signed-out' });

  mode = 'server';
  const serverErr = await client.getCurrentUser();
  assert.equal(serverErr.status, 'error');
  if (serverErr.status === 'error') {
    assert.equal(serverErr.error.code, 'SERVER_ERROR');
  }

  mode = 'offline';
  const offlineErr = await client.getCurrentUser();
  assert.equal(offlineErr.status, 'error');
  if (offlineErr.status === 'error') {
    assert.equal(offlineErr.error.code, 'NETWORK_ERROR');
  }
});

test('getSafeInternalRedirect blocks open redirects and auth loops while keeping valid internal paths', () => {
  assert.equal(getSafeInternalRedirect(null), '/');
  assert.equal(getSafeInternalRedirect('https://evil.example/phish'), '/');
  assert.equal(getSafeInternalRedirect('//evil.example/phish'), '/');
  assert.equal(getSafeInternalRedirect('/\\evil.example'), '/');
  assert.equal(getSafeInternalRedirect('/login?redirect=/movies'), '/');
  assert.equal(getSafeInternalRedirect('/register'), '/');
  assert.equal(
    getSafeInternalRedirect('/movies/midnight-horizon?tab=now-showing#showtimes'),
    '/movies/midnight-horizon?tab=now-showing#showtimes',
  );
  assert.equal(getSafeInternalRedirect('/booking/gl-midnight-horizon-d0-1915'), '/booking/gl-midnight-horizon-d0-1915');
});
