import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const SRC_ROOT = resolve(import.meta.dirname, '..', '..');

test('Footer links Coming Soon and Now Showing using the ?tab= query parameter (NAV-03)', () => {
  const footerSrc = readFileSync(resolve(SRC_ROOT, 'components/layout/Footer.tsx'), 'utf8');
  assert.doesNotMatch(footerSrc, /\/movies\?status=/);
  assert.match(footerSrc, /\/movies\?tab=now-showing/);
  assert.match(footerSrc, /\/movies\?tab=coming-soon/);
});

test('Navbar includes My Bookings in desktop navigation and MobileMenu avoids duplicate links (NAV-04, NAV-05)', () => {
  const navbarSrc = readFileSync(resolve(SRC_ROOT, 'components/layout/Navbar.tsx'), 'utf8');
  const mobileMenuSrc = readFileSync(resolve(SRC_ROOT, 'components/layout/MobileMenu.tsx'), 'utf8');

  assert.match(navbarSrc, /to:\s*'\/movies'/);
  assert.match(navbarSrc, /to:\s*'\/cinemas'/);
  assert.match(navbarSrc, /label:\s*'My Bookings',\s*to:\s*'\/my-bookings'/);
  assert.match(navbarSrc, /to:\s*'\/how-it-works'/);

  // MobileMenu should not re-list primary links inside BASE_SECONDARY_LINKS
  assert.doesNotMatch(mobileMenuSrc, /BASE_SECONDARY_LINKS[\s\S]*\/how-it-works/);
  assert.doesNotMatch(mobileMenuSrc, /BASE_SECONDARY_LINKS[\s\S]*\/my-bookings/);
});

test('HowItWorksPage replaces placeholder and removes dead /movies/last-matinee route (NAV-02)', () => {
  const appSrc = readFileSync(resolve(SRC_ROOT, 'App.tsx'), 'utf8');
  const howItWorksSrc = readFileSync(resolve(SRC_ROOT, 'pages/HowItWorksPage.tsx'), 'utf8');
  const placeholderShellSrc = readFileSync(resolve(SRC_ROOT, 'pages/PlaceholderShell.tsx'), 'utf8');

  assert.match(appSrc, /import\(['"]\.\/pages\/HowItWorksPage['"]\)/);
  assert.match(howItWorksSrc, /No real payment is collected/i);
  assert.match(howItWorksSrc, /Not valid for cinema admission/i);
  assert.match(howItWorksSrc, /Holds are temporary/i);
  assert.match(howItWorksSrc, /Seat availability can change/i);
  assert.doesNotMatch(howItWorksSrc, /last-matinee/);
  assert.doesNotMatch(placeholderShellSrc, /\/movies\/last-matinee/);
});
