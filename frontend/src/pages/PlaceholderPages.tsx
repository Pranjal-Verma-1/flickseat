import { PlaceholderShell } from './PlaceholderShell';
import { usePageTitle } from '../lib/usePageTitle';

export function HowItWorksPage() {
  usePageTitle('How it works');
  return (
    <PlaceholderShell
      routePath="/how-it-works"
      title="How FlickSeat works"
      summary="Pick a film, choose your exact seat on an architectural hall map, and receive a crisp digital ticket stub ready for the usher."
      phaseNote="Interactive walkthrough sections and live seat-hold explanations will arrive with the full homepage and booking phase."
    />
  );
}

export function AdminPage() {
  usePageTitle('Admin Portal');
  return (
    <PlaceholderShell
      routePath="/admin"
      title="Cinema Operations Portal"
      summary="Manage film programming, screen layouts, showtime schedules, and box-office capacity."
      phaseNote="Admin dashboard and role-based Spring Security guards are out of scope for Phase 1."
      stickerText="Admin Shell"
    />
  );
}
