import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { canShowAdminNav } from '../../lib/adminClient.ts';
import { createAuthClient } from '../../lib/authClient.ts';

const SRC_ROOT = resolve(import.meta.dirname, '..', '..');

test('MobileMenu is outside pointer-events-none header and sets pointer-events-auto on dialog', () => {
  const navbarSrc = readFileSync(resolve(SRC_ROOT, 'components/layout/Navbar.tsx'), 'utf8');
  const mobileMenuSrc = readFileSync(resolve(SRC_ROOT, 'components/layout/MobileMenu.tsx'), 'utf8');

  const headerCloseIdx = navbarSrc.indexOf('</header>');
  const mobileMenuIdx = navbarSrc.indexOf('<MobileMenu ');
  assert.ok(headerCloseIdx !== -1, 'Navbar must contain </header>');
  assert.ok(mobileMenuIdx !== -1, 'Navbar must render <MobileMenu />');
  assert.ok(
    mobileMenuIdx > headerCloseIdx,
    'MobileMenu must be rendered outside the pointer-events-none <header>',
  );

  assert.match(
    mobileMenuSrc,
    /<dialog[\s\S]*?id="mobile-nav-drawer"[\s\S]*?className="flickseat-dialog pointer-events-auto/,
    'MobileMenu <dialog> must explicitly set pointer-events-auto',
  );
  assert.match(
    mobileMenuSrc,
    /const handleSignOut = async \(\) => \{\s*if \(isLoggingOut\) return;\s*const ok = await logout\(\);\s*if \(ok\) onClose\(\);\s*\};/,
    'MobileMenu handleSignOut must guard duplicate calls and close drawer after successful logout',
  );
  assert.match(
    mobileMenuSrc,
    /onClick=\{\(\) => void handleSignOut\(\)\}/,
    'MobileMenu Sign out button must invoke handleSignOut',
  );
});

test('logout sends exactly one POST /api/v1/auth/logout and hides admin nav after session clears', async () => {
  const adminUser = {
    id: 'usr-admin-1',
    email: 'admin@example.com',
    role: 'ADMIN' as const,
    createdAt: '2026-12-20T00:00:00Z',
  };
  assert.equal(canShowAdminNav('signed-in', adminUser), true);

  let logoutCalls = 0;
  const client = createAuthClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (input, init = {}) => {
      if (input.endsWith('/api/v1/auth/csrf')) {
        return new Response(
          JSON.stringify({ token: 'csrf-1', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (input.endsWith('/api/v1/auth/logout')) {
        logoutCalls += 1;
        assert.equal(init.method, 'POST');
        assert.equal(init.credentials, 'include');
        const headers = new Headers(init.headers);
        assert.equal(headers.get('X-CSRF-TOKEN'), 'csrf-1');
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected URL: ${input}`);
    },
  });

  await client.logout();
  assert.equal(logoutCalls, 1);
  assert.equal(canShowAdminNav('signed-out', null), false);
});
