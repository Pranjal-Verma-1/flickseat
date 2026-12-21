import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { PageShell } from './components/layout/PageShell';
import { AuthProvider } from './contexts/AuthContext';
import { HomePage } from './pages/HomePage';

const DesignSystemPage = import.meta.env.DEV
  ? lazy(() =>
      import('./pages/DesignSystemPage').then((m) => ({ default: m.DesignSystemPage })),
    )
  : null;
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const MoviesPage = lazy(() =>
  import('./pages/MoviesPage').then((m) => ({ default: m.MoviesPage })),
);
const MovieDetailPage = lazy(() =>
  import('./pages/MovieDetailPage').then((m) => ({ default: m.MovieDetailPage })),
);
const CinemasPage = lazy(() =>
  import('./pages/CinemasPage').then((m) => ({ default: m.CinemasPage })),
);
const CinemaDetailPage = lazy(() =>
  import('./pages/CinemaDetailPage').then((m) => ({ default: m.CinemaDetailPage })),
);
const HowItWorksPage = lazy(() =>
  import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })),
);
const BookingPage = lazy(() =>
  import('./pages/BookingPage').then((m) => ({ default: m.BookingPage })),
);
const BookingReviewPage = lazy(() =>
  import('./pages/BookingReviewPage').then((m) => ({ default: m.BookingReviewPage })),
);
const BookingConfirmationPage = lazy(() =>
  import('./pages/BookingConfirmationPage').then((m) => ({
    default: m.BookingConfirmationPage,
  })),
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const MyBookingsPage = lazy(() =>
  import('./pages/MyBookingsPage').then((m) => ({ default: m.MyBookingsPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminMoviesPage = lazy(() =>
  import('./pages/AdminMoviesPage').then((m) => ({ default: m.AdminMoviesPage })),
);
const AdminMovieCreatePage = lazy(() =>
  import('./pages/AdminMovieCreatePage').then((m) => ({ default: m.AdminMovieCreatePage })),
);
const AdminMovieEditPage = lazy(() =>
  import('./pages/AdminMovieEditPage').then((m) => ({ default: m.AdminMovieEditPage })),
);
const AdminCinemasPage = lazy(() =>
  import('./pages/AdminCinemasPage').then((m) => ({ default: m.AdminCinemasPage })),
);
const AdminCinemaCreatePage = lazy(() =>
  import('./pages/AdminCinemaCreatePage').then((m) => ({ default: m.AdminCinemaCreatePage })),
);
const AdminCinemaEditPage = lazy(() =>
  import('./pages/AdminCinemaEditPage').then((m) => ({ default: m.AdminCinemaEditPage })),
);
const AdminAuditoriumsPage = lazy(() =>
  import('./pages/AdminAuditoriumsPage').then((m) => ({ default: m.AdminAuditoriumsPage })),
);
const AdminAuditoriumCreatePage = lazy(() =>
  import('./pages/AdminAuditoriumCreatePage').then((m) => ({ default: m.AdminAuditoriumCreatePage })),
);
const AdminAuditoriumEditPage = lazy(() =>
  import('./pages/AdminAuditoriumEditPage').then((m) => ({ default: m.AdminAuditoriumEditPage })),
);
const AdminShowtimesPage = lazy(() =>
  import('./pages/AdminShowtimesPage').then((m) => ({ default: m.AdminShowtimesPage })),
);
const AdminShowtimeCreatePage = lazy(() =>
  import('./pages/AdminShowtimeCreatePage').then((m) => ({ default: m.AdminShowtimeCreatePage })),
);
const AdminShowtimeEditPage = lazy(() =>
  import('./pages/AdminShowtimeEditPage').then((m) => ({ default: m.AdminShowtimeEditPage })),
);
const AdminBookingsPage = lazy(() =>
  import('./pages/AdminBookingsPage').then((m) => ({ default: m.AdminBookingsPage })),
);
const AdminBookingDetailPage = lazy(() =>
  import('./pages/AdminBookingDetailPage').then((m) => ({ default: m.AdminBookingDetailPage })),
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-12 space-y-6"
    >
      <div className="h-5 w-44 rounded bg-[var(--color-paper-beige)]" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 aspect-[5/7] max-w-[320px] rounded-[16px] bg-[var(--color-paper-beige)]" />
        <div className="lg:col-span-8 space-y-4">
          <div className="h-6 w-48 rounded bg-[var(--color-paper-beige)]" />
          <div className="h-12 w-3/4 rounded bg-[var(--color-paper-beige)]" />
          <div className="h-24 w-full rounded-[12px] bg-white border border-[var(--border-subtle)]" />
        </div>
      </div>
      <p className="sr-only">Loading view…</p>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <PageShell>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/movies" element={<MoviesPage />} />
                <Route path="/movies/:slug" element={<MovieDetailPage />} />
                <Route path="/cinemas" element={<CinemasPage />} />
                <Route path="/cinemas/:slug" element={<CinemaDetailPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/booking/:showId" element={<BookingPage />} />
                <Route path="/booking/:showId/review" element={<BookingReviewPage />} />
                <Route
                  path="/booking/:showId/confirmation/:bookingId"
                  element={<BookingConfirmationPage />}
                />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/my-bookings" element={<MyBookingsPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/movies" element={<AdminMoviesPage />} />
                <Route path="/admin/movies/new" element={<AdminMovieCreatePage />} />
                <Route path="/admin/movies/:movieId/edit" element={<AdminMovieEditPage />} />
                <Route path="/admin/cinemas" element={<AdminCinemasPage />} />
                <Route path="/admin/cinemas/new" element={<AdminCinemaCreatePage />} />
                <Route path="/admin/cinemas/:cinemaId/edit" element={<AdminCinemaEditPage />} />
                <Route path="/admin/cinemas/:cinemaId/auditoriums" element={<AdminAuditoriumsPage />} />
                <Route path="/admin/cinemas/:cinemaId/auditoriums/new" element={<AdminAuditoriumCreatePage />} />
                <Route
                  path="/admin/cinemas/:cinemaId/auditoriums/:auditoriumCode/edit"
                  element={<AdminAuditoriumEditPage />}
                />
                <Route path="/admin/showtimes" element={<AdminShowtimesPage />} />
                <Route path="/admin/showtimes/new" element={<AdminShowtimeCreatePage />} />
                <Route path="/admin/showtimes/:showtimeId/edit" element={<AdminShowtimeEditPage />} />
                <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                <Route path="/admin/bookings/:bookingId" element={<AdminBookingDetailPage />} />
                {import.meta.env.DEV && DesignSystemPage ? (
                  <Route path="/design-system" element={<DesignSystemPage />} />
                ) : null}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </PageShell>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
