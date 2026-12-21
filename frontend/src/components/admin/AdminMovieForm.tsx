import { AlertCircle, Film, Loader2, Lock, Save } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ADMIN_MOVIE_FORMATS,
  canMoveMovieToComingSoon,
  hasMovieFormChanges,
  slugifyMovieTitle,
  validateMovieFormValues,
  type AdminMovieDto,
  type AdminMovieFormValues,
  type AdminMovieReleaseStatus,
} from '../../lib/adminMoviesClient';
import { Button } from '../ui/Button';

interface AdminMovieFormProps {
  mode: 'create' | 'edit';
  initialValues: AdminMovieFormValues;
  existingMovie?: AdminMovieDto;
  isSubmitting: boolean;
  serverError: string | null;
  serverFieldErrors: Record<string, string>;
  onSubmit: (values: AdminMovieFormValues) => Promise<void>;
  onCancel: () => void;
}

const INPUT_CLASS =
  'w-full rounded-[10px] border border-[#202020]/25 bg-white px-3.5 py-2.5 text-sm text-[#202020] placeholder:text-[#202020]/40 focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B] disabled:bg-[#F5F1E9] disabled:text-[#202020]/70';

const LABEL_CLASS = 'block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5';

export function AdminMovieForm({
  mode,
  initialValues,
  existingMovie,
  isSubmitting,
  serverError,
  serverFieldErrors,
  onSubmit,
  onCancel,
}: AdminMovieFormProps) {
  const [values, setValues] = useState<AdminMovieFormValues>(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [slugTouched, setSlugTouched] = useState(mode === 'edit');
  const [posterLoadFailed, setPosterLoadFailed] = useState(false);
  const submittingRef = useRef(false);

  // Sync when editing a newly loaded movie
  useEffect(() => {
    setValues(initialValues);
    setClientErrors({});
    setPosterLoadFailed(false);
    setSlugTouched(mode === 'edit');
  }, [initialValues, mode]);

  const isDirty = hasMovieFormChanges(initialValues, values) || (mode === 'create' && values.slug !== initialValues.slug);

  // Warn on browser tab close / reload when unsaved edits exist
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const mergedErrors: Record<string, string> = { ...serverFieldErrors, ...clientErrors };

  const comingSoonGuard = existingMovie
    ? canMoveMovieToComingSoon(existingMovie)
    : { allowed: true, reason: null };

  const updateField = <K extends keyof AdminMovieFormValues>(
    field: K,
    value: AdminMovieFormValues[K],
  ) => {
    setValues((prev) => {
      const next = { ...prev, [field]: value };
      if (mode === 'create' && field === 'title' && !slugTouched && typeof value === 'string') {
        next.slug = slugifyMovieTitle(value);
      }
      return next;
    });
    if (field === 'posterPath') {
      setPosterLoadFailed(false);
    }
    setClientErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  const toggleFormat = (format: string) => {
    setValues((prev) => {
      const exists = prev.supportedFormats.includes(format);
      const nextFormats = exists
        ? prev.supportedFormats.filter((f) => f !== format)
        : [...prev.supportedFormats, format];
      return { ...prev, supportedFormats: nextFormats };
    });
    setClientErrors((prev) => {
      if (!prev.supportedFormats) return prev;
      const copy = { ...prev };
      delete copy.supportedFormats;
      return copy;
    });
  };

  const handleCancel = () => {
    if (isDirty && !window.confirm('You have unsaved changes. Discard them and leave this page?')) {
      return;
    }
    onCancel();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) return;

    const validationErrors = validateMovieFormValues(values, mode);
    if (Object.keys(validationErrors).length > 0) {
      setClientErrors(validationErrors);
      return;
    }

    if (mode === 'edit' && !isDirty) {
      return;
    }

    submittingRef.current = true;
    try {
      await onSubmit(values);
    } finally {
      submittingRef.current = false;
    }
  };

  const posterPreviewUrl = values.posterPath.trim();

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#202020] bg-[#FFF43B]/45 px-4 py-3.5 flex items-start gap-2.5 text-sm text-[#202020]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-bold">Could not save movie</p>
            <p>{serverError}</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5 rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)]">
          {mode === 'edit' && existingMovie ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#202020]/15 bg-[#F5F1E9] p-4">
              <div>
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Public Movie ID (Immutable)
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#202020] break-all">
                  {existingMovie.movieId}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Discovery Slug (Immutable)
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#202020] break-all">
                  /movies/{existingMovie.slug}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="movie-title" className={LABEL_CLASS}>
                Title *
              </label>
              <input
                id="movie-title"
                name="title"
                type="text"
                required
                value={values.title}
                onChange={(e) => updateField('title', e.target.value)}
                aria-invalid={Boolean(mergedErrors.title)}
                aria-describedby={mergedErrors.title ? 'movie-title-error' : undefined}
                placeholder="e.g., The Midnight Projectionist"
                className={INPUT_CLASS}
              />
              {mergedErrors.title ? (
                <p id="movie-title-error" className="mt-1 text-xs font-semibold text-[#b91c1c]">
                  {mergedErrors.title}
                </p>
              ) : null}
            </div>

            {mode === 'create' ? (
              <div className="sm:col-span-2">
                <label htmlFor="movie-slug" className={LABEL_CLASS}>
                  Slug * (Immutable after creation)
                </label>
                <input
                  id="movie-slug"
                  name="slug"
                  type="text"
                  required
                  value={values.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    updateField('slug', e.target.value.toLowerCase());
                  }}
                  aria-invalid={Boolean(mergedErrors.slug)}
                  aria-describedby={mergedErrors.slug ? 'movie-slug-error' : 'movie-slug-help'}
                  placeholder="the-midnight-projectionist"
                  className={`${INPUT_CLASS} font-mono`}
                />
                <p id="movie-slug-help" className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  Public URL preview: <code>/movies/{values.slug.trim() || 'your-slug'}</code>
                </p>
                {mergedErrors.slug ? (
                  <p id="movie-slug-error" className="mt-1 text-xs font-semibold text-[#b91c1c]">
                    {mergedErrors.slug}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="sm:col-span-2">
              <label htmlFor="movie-tagline" className={LABEL_CLASS}>
                Tagline
              </label>
              <input
                id="movie-tagline"
                name="tagline"
                type="text"
                value={values.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                aria-invalid={Boolean(mergedErrors.tagline)}
                placeholder="Optional editorial one-liner"
                className={INPUT_CLASS}
              />
              {mergedErrors.tagline ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{mergedErrors.tagline}</p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="movie-synopsis" className={LABEL_CLASS}>
                Synopsis *
              </label>
              <textarea
                id="movie-synopsis"
                name="synopsis"
                required
                rows={3}
                value={values.synopsis}
                onChange={(e) => updateField('synopsis', e.target.value)}
                aria-invalid={Boolean(mergedErrors.synopsis)}
                aria-describedby={mergedErrors.synopsis ? 'movie-synopsis-error' : undefined}
                placeholder="Short summary shown in catalog cards and hero sections."
                className={INPUT_CLASS}
              />
              {mergedErrors.synopsis ? (
                <p id="movie-synopsis-error" className="mt-1 text-xs font-semibold text-[#b91c1c]">
                  {mergedErrors.synopsis}
                </p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="movie-expanded-synopsis" className={LABEL_CLASS}>
                Expanded Synopsis
              </label>
              <textarea
                id="movie-expanded-synopsis"
                name="expandedSynopsis"
                rows={4}
                value={values.expandedSynopsis}
                onChange={(e) => updateField('expandedSynopsis', e.target.value)}
                placeholder="Optional longer programme notes for the movie detail page."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="movie-genre" className={LABEL_CLASS}>
                Genre *
              </label>
              <input
                id="movie-genre"
                name="genre"
                type="text"
                required
                value={values.genre}
                onChange={(e) => updateField('genre', e.target.value)}
                aria-invalid={Boolean(mergedErrors.genre)}
                placeholder="e.g., Drama"
                className={INPUT_CLASS}
              />
              {mergedErrors.genre ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{mergedErrors.genre}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="movie-duration" className={LABEL_CLASS}>
                Duration (minutes) *
              </label>
              <input
                id="movie-duration"
                name="durationMinutes"
                type="number"
                min={1}
                max={600}
                required
                value={values.durationMinutes}
                onChange={(e) => updateField('durationMinutes', e.target.value)}
                aria-invalid={Boolean(mergedErrors.durationMinutes)}
                className={INPUT_CLASS}
              />
              {mergedErrors.durationMinutes ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">
                  {mergedErrors.durationMinutes}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="movie-language" className={LABEL_CLASS}>
                Language *
              </label>
              <input
                id="movie-language"
                name="language"
                type="text"
                required
                value={values.language}
                onChange={(e) => updateField('language', e.target.value)}
                aria-invalid={Boolean(mergedErrors.language)}
                placeholder="e.g., English"
                className={INPUT_CLASS}
              />
              {mergedErrors.language ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{mergedErrors.language}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="movie-age-rating" className={LABEL_CLASS}>
                Age Rating *
              </label>
              <input
                id="movie-age-rating"
                name="ageRating"
                type="text"
                required
                value={values.ageRating}
                onChange={(e) => updateField('ageRating', e.target.value)}
                aria-invalid={Boolean(mergedErrors.ageRating)}
                placeholder="e.g., UA"
                className={INPUT_CLASS}
              />
              {mergedErrors.ageRating ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{mergedErrors.ageRating}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="movie-director" className={LABEL_CLASS}>
                Director
              </label>
              <input
                id="movie-director"
                name="director"
                type="text"
                value={values.director}
                onChange={(e) => updateField('director', e.target.value)}
                placeholder="Optional director name"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="movie-status" className={LABEL_CLASS}>
                Release Status *
              </label>
              <select
                id="movie-status"
                name="releaseStatus"
                value={values.releaseStatus}
                onChange={(e) =>
                  updateField('releaseStatus', e.target.value as AdminMovieReleaseStatus)
                }
                className={INPUT_CLASS}
              >
                <option value="COMING_SOON">Coming Soon</option>
                <option value="NOW_SHOWING">Now Showing</option>
              </select>
              {mode === 'edit' && !comingSoonGuard.allowed && values.releaseStatus === 'COMING_SOON' ? (
                <p className="mt-1.5 text-xs font-semibold text-[#92400e] bg-[#FFF43B]/35 border border-[#202020]/15 rounded-lg p-2">
                  {comingSoonGuard.reason}
                </p>
              ) : mode === 'edit' && !comingSoonGuard.allowed ? (
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  Protected: {comingSoonGuard.reason}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="movie-release-window" className={LABEL_CLASS}>
                Release Window
              </label>
              <input
                id="movie-release-window"
                name="releaseWindow"
                type="text"
                value={values.releaseWindow}
                onChange={(e) => updateField('releaseWindow', e.target.value)}
                placeholder="e.g., December 2026"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="movie-release-label" className={LABEL_CLASS}>
                Release Label
              </label>
              <input
                id="movie-release-label"
                name="releaseLabel"
                type="text"
                value={values.releaseLabel}
                onChange={(e) => updateField('releaseLabel', e.target.value)}
                placeholder="e.g., Now Showing"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <fieldset>
                <legend className={LABEL_CLASS}>Supported Formats *</legend>
                <div className="flex flex-wrap gap-2.5">
                  {ADMIN_MOVIE_FORMATS.map((fmt) => {
                    const checked = values.supportedFormats.includes(fmt);
                    return (
                      <label
                        key={fmt}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#FFF43B] border-[#202020] text-[#202020]'
                            : 'bg-white border-[#202020]/25 text-[var(--text-secondary)] hover:bg-[#F5F1E9]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFormat(fmt)}
                          className="accent-[#202020]"
                        />
                        {fmt}
                      </label>
                    );
                  })}
                </div>
                {mergedErrors.supportedFormats ? (
                  <p className="mt-1.5 text-xs font-semibold text-[#b91c1c]">
                    {mergedErrors.supportedFormats}
                  </p>
                ) : null}
              </fieldset>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="movie-cast" className={LABEL_CLASS}>
                Cast Members (comma-separated)
              </label>
              <input
                id="movie-cast"
                name="castMembers"
                type="text"
                value={values.castMembersText}
                onChange={(e) => updateField('castMembersText', e.target.value)}
                aria-invalid={Boolean(mergedErrors.castMembers)}
                placeholder="e.g., Ananya Rao, Dev Kulkarni, Kabir Sen"
                className={INPUT_CLASS}
              />
              {mergedErrors.castMembers ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{mergedErrors.castMembers}</p>
              ) : null}
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-[#202020]/15 bg-white p-5 shadow-[var(--shadow-paper-sm)] space-y-4">
            <h2 className="text-sm font-bold tracking-tight text-[#202020]">Poster Artwork</h2>

            <div className="aspect-[3/4] w-full max-w-[240px] mx-auto rounded-xl border border-[#202020]/15 bg-[#E5DDCF] overflow-hidden flex items-center justify-center">
              {posterPreviewUrl && !posterLoadFailed ? (
                <img
                  src={posterPreviewUrl}
                  alt={values.posterAlt.trim() || `${values.title.trim() || 'Movie'} poster preview`}
                  onError={() => setPosterLoadFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-4 text-center space-y-2 text-[var(--text-secondary)]">
                  <Film className="w-8 h-8 mx-auto opacity-50" aria-hidden="true" />
                  <p className="text-xs font-medium">
                    {posterLoadFailed
                      ? 'Preview unavailable for this path'
                      : 'Enter a poster path or HTTPS URL'}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="movie-poster-path" className={LABEL_CLASS}>
                Poster Path or URL *
              </label>
              <input
                id="movie-poster-path"
                name="posterPath"
                type="text"
                required
                value={values.posterPath}
                onChange={(e) => updateField('posterPath', e.target.value)}
                aria-invalid={Boolean(mergedErrors.posterPath)}
                placeholder="/posters/film.svg or https://..."
                className={INPUT_CLASS}
              />
              {mergedErrors.posterPath ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">
                  {mergedErrors.posterPath}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="movie-poster-alt" className={LABEL_CLASS}>
                Poster Alt Text
              </label>
              <input
                id="movie-poster-alt"
                name="posterAlt"
                type="text"
                value={values.posterAlt}
                onChange={(e) => updateField('posterAlt', e.target.value)}
                placeholder="Describe the poster artwork"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {mode === 'edit' && existingMovie ? (
            <div className="rounded-2xl border border-[#202020]/15 bg-[#F5F1E9] p-5 space-y-2 text-xs text-[var(--text-secondary)]">
              <p className="font-extrabold uppercase tracking-[0.1em] text-[#202020]">
                Screening & Booking Activity
              </p>
              <p>Total screenings: <strong className="text-[#202020]">{existingMovie.totalScreenings}</strong></p>
              <p>Upcoming screenings: <strong className="text-[#202020]">{existingMovie.upcomingScreenings}</strong></p>
              <p>Confirmed DEMO bookings: <strong className="text-[#202020]">{existingMovie.confirmedBookingCount}</strong></p>
              <p>Active holds: <strong className="text-[#202020]">{existingMovie.activeHoldCount}</strong></p>
            </div>
          ) : null}
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#202020]/15 bg-white px-5 py-4 shadow-[var(--shadow-paper-sm)]">
        <p className="text-xs text-[var(--text-secondary)]">
          {isDirty ? 'Unsaved changes pending.' : 'No unsaved changes.'}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="md" onClick={handleCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="yellow"
            size="md"
            disabled={isSubmitting || (mode === 'edit' && !isDirty)}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Saving…
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                {mode === 'create' ? 'Create movie' : 'Save changes'}
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
