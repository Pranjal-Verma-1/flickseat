import { PlaceholderShell } from './PlaceholderShell';
import { usePageTitle } from '../lib/usePageTitle';

export function AdminPage() {
  usePageTitle('Admin Portal');
  return (
    <PlaceholderShell
      routePath="/admin"
      title="Cinema Operations Portal"
      summary="Manage film programming, screen layouts, showtime schedules, and box-office capacity."
      phaseNote="Superseded by the dedicated AdminDashboardPage under /admin."
      stickerText="Admin Shell"
    />
  );
}
