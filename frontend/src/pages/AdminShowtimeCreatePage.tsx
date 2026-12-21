import { AlertCircle, ArrowLeft, Info, Loader2, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import { adminCinemasClient, type AdminAuditoriumDto, type AdminCinemaDto } from '../lib/adminCinemasClient';
import { adminMoviesClient, type AdminMovieDto } from '../lib/adminMoviesClient';
import {
  AdminShowtimeApiError,
  adminShowtimesClient,
  buildCreateShowtimePayload,
  estimateEndTimeIst,
  intersectCompatibleFormats,
  istLocalInputToUtcIso,
  validateCreateShowtimeValues,
  type CreateAdminShowtimeFormValues,
} from '../lib/adminShowtimesClient';
import { usePageTitle } from '../lib/usePageTitle';

const INPUT_CLASS =
  'w-full rounded-[10px] border border-[#202020]/25 bg-white px-3.5 py-2.5 text-sm text-[#202020] focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B] disabled:bg-[#F5F1E9]';
const LABEL_CLASS = 'block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5';

function defaultFutureDateIst(): string {
  const d = new Date(Date.now() + 2 * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function AdminShowtimeCreateContent() {
  const navigate = useNavigate();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();

  const [movies, setMovies] = useState<AdminMovieDto[]>([]);
  const [cinemas, setCinemas] = useState<AdminCinemaDto[]>([]);
  const [auditoriums, setAuditoriums] = useState<AdminAuditoriumDto[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);

  const [values, setValues] = useState<CreateAdminShowtimeFormValues>({
    movieId: '',
    cinemaId: '',
    auditoriumCode: '',
    format: '',
    language: 'English',
    dateIst: defaultFutureDateIst(),
    timeIst: '18:00',
    basePriceInr: '300',
  });
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      adminMoviesClient.listMovies({ page: 0, size: 50, status: 'NOW_SHOWING' }, controller.signal),
      adminCinemasClient.listCinemas({ page: 0, size: 50 }, controller.signal),
    ])
      .then(([m, c]) => {
        if (controller.signal.aborted) return;
        setMovies(m.movies);
        setCinemas(c.cinemas);
        setIsLoadingOptions(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setIsLoadingOptions(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!values.cinemaId) {
      setAuditoriums([]);
      return;
    }
    const controller = new AbortController();
    adminCinemasClient
      .listAuditoriums(values.cinemaId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setAuditoriums(res.auditoriums);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAuditoriums([]);
      });
    return () => controller.abort();
  }, [values.cinemaId]);

  const selectedMovie = movies.find((m) => m.movieId === values.movieId) ?? null;
  const selectedAuditorium = auditoriums.find((a) => a.code === values.auditoriumCode) ?? null;

  const compatibleFormats = useMemo(() => {
    if (!selectedMovie || !selectedAuditorium) return [];
    return intersectCompatibleFormats(
      selectedMovie.supportedFormats,
      selectedAuditorium.supportedFormats,
    );
  }, [selectedAuditorium, selectedMovie]);

  // Keep format valid when movie or auditorium changes
  useEffect(() => {
    if (compatibleFormats.length > 0 && !compatibleFormats.includes(values.format)) {
      setValues((v) => ({ ...v, format: compatibleFormats[0] }));
    } else if (compatibleFormats.length === 0 && values.format) {
      setValues((v) => ({ ...v, format: '' }));
    }
  }, [compatibleFormats, values.format]);

  const startsAtIso = istLocalInputToUtcIso(values.dateIst, values.timeIst);
  const estimatedEnd =
    startsAtIso && selectedMovie
      ? estimateEndTimeIst(startsAtIso, selectedMovie.durationMinutes)
      : null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    const errs = validateCreateShowtimeValues(values);
    if (Object.keys(errs).length > 0) {
      setClientErrors(errs);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setServerError(null);
    try {
      const created = await adminShowtimesClient.createShowtime(
        buildCreateShowtimePayload(values),
        { ensureCsrfToken, clearCsrfToken },
      );
      navigate(`/admin/showtimes/${encodeURIComponent(created.showtimeId)}/edit`, {
        replace: true,
        state: {
          notice: `Scheduled "${created.movieTitle}" with ${created.totalSeats} seats initialized atomically.`,
        },
      });
    } catch (err) {
      if (err instanceof AdminShowtimeApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setServerError(
        err instanceof AdminShowtimeApiError ? err.message : 'Unable to schedule showtime.',
      );
    } finally {
      setIsSubmitting(false);
      submittingRef.current = false;
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          to="/admin/showtimes"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Showtimes Management
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            Schedule Showtime
          </h1>
          <Sticker tone="lime" shape="stamp" rotation={-1}>IST · Asia/Kolkata</Sticker>
        </div>
      </header>

      <div role="note" className="rounded-xl border border-[#202020]/20 bg-[#FFF43B]/35 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#202020]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          The backend performs authoritative auditorium overlap validation (<code>409 SHOWTIME_SCHEDULE_CONFLICT</code>)
          and provisions all seat inventory rows atomically inside one transaction.
        </span>
      </div>

      {serverError ? (
        <div role="alert" className="rounded-xl border-2 border-[#202020] bg-[#FFF43B]/45 px-4 py-3.5 flex items-start gap-2.5 text-sm text-[#202020]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="st-movie" className={LABEL_CLASS}>Movie (Now Showing) *</label>
              <select
                id="st-movie"
                value={values.movieId}
                disabled={isLoadingOptions}
                onChange={(e) => {
                  const chosen = movies.find((m) => m.movieId === e.target.value);
                  setValues((v) => ({
                    ...v,
                    movieId: e.target.value,
                    language: chosen?.language || v.language,
                  }));
                  setClientErrors((p) => { const c = { ...p }; delete c.movieId; return c; });
                }}
                className={INPUT_CLASS}
              >
                <option value="">Select a movie…</option>
                {movies.map((m) => (
                  <option key={m.movieId} value={m.movieId}>
                    {m.title} ({m.durationMinutes} min)
                  </option>
                ))}
              </select>
              {clientErrors.movieId ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.movieId}</p> : null}
            </div>

            <div>
              <label htmlFor="st-cinema" className={LABEL_CLASS}>Cinema *</label>
              <select
                id="st-cinema"
                value={values.cinemaId}
                disabled={isLoadingOptions}
                onChange={(e) => {
                  setValues((v) => ({ ...v, cinemaId: e.target.value, auditoriumCode: '', format: '' }));
                  setClientErrors((p) => { const c = { ...p }; delete c.cinemaId; return c; });
                }}
                className={INPUT_CLASS}
              >
                <option value="">Select a cinema…</option>
                {cinemas.map((c) => (
                  <option key={c.cinemaId} value={c.cinemaId}>{c.name}</option>
                ))}
              </select>
              {clientErrors.cinemaId ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.cinemaId}</p> : null}
            </div>

            <div>
              <label htmlFor="st-audi" className={LABEL_CLASS}>Auditorium *</label>
              <select
                id="st-audi"
                value={values.auditoriumCode}
                disabled={!values.cinemaId}
                onChange={(e) => {
                  setValues((v) => ({ ...v, auditoriumCode: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.auditoriumCode; return c; });
                }}
                className={INPUT_CLASS}
              >
                <option value="">Select an auditorium…</option>
                {auditoriums.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.name} ({a.code} · {a.physicalSeatCount} seats)
                  </option>
                ))}
              </select>
              {clientErrors.auditoriumCode ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.auditoriumCode}</p> : null}
            </div>

            <div>
              <label htmlFor="st-format" className={LABEL_CLASS}>Compatible Format *</label>
              <select
                id="st-format"
                value={values.format}
                disabled={compatibleFormats.length === 0}
                onChange={(e) => {
                  setValues((v) => ({ ...v, format: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.format; return c; });
                }}
                className={INPUT_CLASS}
              >
                {compatibleFormats.length === 0 ? (
                  <option value="">Select movie &amp; auditorium</option>
                ) : (
                  compatibleFormats.map((fmt) => <option key={fmt} value={fmt}>{fmt}</option>)
                )}
              </select>
              {selectedMovie && selectedAuditorium && compatibleFormats.length === 0 ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">
                  No overlapping formats between this movie and auditorium.
                </p>
              ) : clientErrors.format ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.format}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="st-language" className={LABEL_CLASS}>Language *</label>
              <input
                id="st-language"
                type="text"
                required
                value={values.language}
                onChange={(e) => {
                  setValues((v) => ({ ...v, language: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.language; return c; });
                }}
                className={INPUT_CLASS}
              />
              {clientErrors.language ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.language}</p> : null}
            </div>

            <div>
              <label htmlFor="st-date" className={LABEL_CLASS}>Date (IST / UTC+05:30) *</label>
              <input
                id="st-date"
                type="date"
                required
                value={values.dateIst}
                onChange={(e) => {
                  setValues((v) => ({ ...v, dateIst: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.startsAt; return c; });
                }}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="st-time" className={LABEL_CLASS}>Start Time (IST) *</label>
              <input
                id="st-time"
                type="time"
                required
                value={values.timeIst}
                onChange={(e) => {
                  setValues((v) => ({ ...v, timeIst: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.startsAt; return c; });
                }}
                className={INPUT_CLASS}
              />
            </div>
            {clientErrors.startsAt ? (
              <p className="sm:col-span-2 -mt-2 text-xs font-semibold text-[#b91c1c]">{clientErrors.startsAt}</p>
            ) : null}

            <div className="sm:col-span-2">
              <label htmlFor="st-price" className={LABEL_CLASS}>Base Ticket Price (Integer INR) *</label>
              <input
                id="st-price"
                type="number"
                min={1}
                max={50000}
                step={1}
                required
                value={values.basePriceInr}
                onChange={(e) => {
                  setValues((v) => ({ ...v, basePriceInr: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.basePriceInr; return c; });
                }}
                className={INPUT_CLASS}
              />
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Seat category surcharges (CLASSIC +₹0, PREMIUM +₹70, ROYAL +₹150) are applied server-side when initializing inventory.
              </p>
              {clientErrors.basePriceInr ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.basePriceInr}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-[#202020]/10">
            <Button type="button" variant="outline" size="md" onClick={() => navigate('/admin/showtimes')}>
              Cancel
            </Button>
            <Button type="submit" variant="yellow" size="md" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Scheduling…
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" aria-hidden="true" />
                  Schedule showtime
                </>
              )}
            </Button>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-2xl border border-[#202020]/15 bg-[#F5F1E9] p-5 space-y-3 h-fit">
          <h2 className="text-sm font-bold text-[#202020]">Schedule Preview</h2>
          <dl className="space-y-2 text-xs text-[var(--text-secondary)]">
            <div className="flex justify-between gap-2">
              <dt>Timezone</dt>
              <dd className="font-bold text-[#202020]">Asia/Kolkata (IST)</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Runtime</dt>
              <dd className="font-bold text-[#202020]">
                {selectedMovie ? `${selectedMovie.durationMinutes} min` : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Estimated end (IST)</dt>
              <dd className="font-bold text-[#202020]">{estimatedEnd ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Seats to initialize</dt>
              <dd className="font-bold text-[#202020]">
                {selectedAuditorium ? selectedAuditorium.physicalSeatCount : '—'}
              </dd>
            </div>
          </dl>
        </aside>
      </form>
    </div>
  );
}

export function AdminShowtimeCreatePage() {
  usePageTitle('Schedule Showtime · Admin');
  return (
    <AdminAccessGate returnPath="/admin/showtimes/new">
      {() => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminShowtimeCreateContent />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
