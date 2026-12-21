import { AlertCircle, Building2, Loader2, Lock, Save } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  buildUpdateCinemaPayload,
  slugifyCinemaName,
  validateCinemaFormValues,
  type AdminCinemaDto,
  type AdminCinemaFormValues,
} from '../../lib/adminCinemasClient';
import { Button } from '../ui/Button';

interface AdminCinemaFormProps {
  mode: 'create' | 'edit';
  initialValues: AdminCinemaFormValues;
  existingCinema?: AdminCinemaDto;
  isSubmitting: boolean;
  serverError: string | null;
  serverFieldErrors: Record<string, string>;
  onSubmit: (values: AdminCinemaFormValues) => Promise<void>;
  onCancel: () => void;
}

const INPUT_CLASS =
  'w-full rounded-[10px] border border-[#202020]/25 bg-white px-3.5 py-2.5 text-sm text-[#202020] placeholder:text-[#202020]/40 focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B] disabled:bg-[#F5F1E9]';

const LABEL_CLASS = 'block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5';

export function AdminCinemaForm({
  mode,
  initialValues,
  existingCinema,
  isSubmitting,
  serverError,
  serverFieldErrors,
  onSubmit,
  onCancel,
}: AdminCinemaFormProps) {
  const [values, setValues] = useState<AdminCinemaFormValues>(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [slugTouched, setSlugTouched] = useState(mode === 'edit');
  const [imgFailed, setImgFailed] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    setValues(initialValues);
    setClientErrors({});
    setImgFailed(false);
    setSlugTouched(mode === 'edit');
  }, [initialValues, mode]);

  const isDirty =
    Object.keys(buildUpdateCinemaPayload(initialValues, values)).length > 0 ||
    (mode === 'create' && values.slug !== initialValues.slug);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const errors: Record<string, string> = { ...serverFieldErrors, ...clientErrors };

  const update = <K extends keyof AdminCinemaFormValues>(field: K, value: AdminCinemaFormValues[K]) => {
    setValues((prev) => {
      const next = { ...prev, [field]: value };
      if (mode === 'create' && field === 'name' && !slugTouched && typeof value === 'string') {
        next.slug = slugifyCinemaName(value);
      }
      return next;
    });
    if (field === 'illustrationPath') setImgFailed(false);
    setClientErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  const handleCancel = () => {
    if (isDirty && !window.confirm('You have unsaved changes. Discard them and leave?')) return;
    onCancel();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    const validation = validateCinemaFormValues(values, mode);
    if (Object.keys(validation).length > 0) {
      setClientErrors(validation);
      return;
    }
    if (mode === 'edit' && !isDirty) return;
    submittingRef.current = true;
    try {
      await onSubmit(values);
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#202020] bg-[#FFF43B]/45 px-4 py-3.5 flex items-start gap-2.5 text-sm text-[#202020]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-bold">Could not save cinema</p>
            <p>{serverError}</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5 rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)]">
          {mode === 'edit' && existingCinema ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#202020]/15 bg-[#F5F1E9] p-4">
              <div>
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Cinema Public ID (Immutable)
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#202020] break-all">
                  {existingCinema.cinemaId}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Discovery Slug (Immutable)
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#202020] break-all">
                  /cinemas/{existingCinema.slug}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="cinema-name" className={LABEL_CLASS}>Cinema Name *</label>
              <input
                id="cinema-name"
                type="text"
                required
                value={values.name}
                onChange={(e) => update('name', e.target.value)}
                aria-invalid={Boolean(errors.name)}
                className={INPUT_CLASS}
              />
              {errors.name ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.name}</p> : null}
            </div>

            {mode === 'create' ? (
              <div className="sm:col-span-2">
                <label htmlFor="cinema-slug" className={LABEL_CLASS}>Slug * (Immutable after creation)</label>
                <input
                  id="cinema-slug"
                  type="text"
                  required
                  value={values.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    update('slug', e.target.value.toLowerCase());
                  }}
                  aria-invalid={Boolean(errors.slug)}
                  className={`${INPUT_CLASS} font-mono`}
                />
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  Public URL: <code>/cinemas/{values.slug.trim() || 'your-slug'}</code>
                </p>
                {errors.slug ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.slug}</p> : null}
              </div>
            ) : null}

            <div>
              <label htmlFor="cinema-area" className={LABEL_CLASS}>Area *</label>
              <input
                id="cinema-area"
                type="text"
                required
                value={values.area}
                onChange={(e) => update('area', e.target.value)}
                aria-invalid={Boolean(errors.area)}
                className={INPUT_CLASS}
              />
              {errors.area ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.area}</p> : null}
            </div>

            <div>
              <label htmlFor="cinema-location" className={LABEL_CLASS}>Location *</label>
              <input
                id="cinema-location"
                type="text"
                required
                value={values.location}
                onChange={(e) => update('location', e.target.value)}
                aria-invalid={Boolean(errors.location)}
                className={INPUT_CLASS}
              />
              {errors.location ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.location}</p> : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cinema-address" className={LABEL_CLASS}>Address *</label>
              <input
                id="cinema-address"
                type="text"
                required
                value={values.address}
                onChange={(e) => update('address', e.target.value)}
                aria-invalid={Boolean(errors.address)}
                className={INPUT_CLASS}
              />
              {errors.address ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.address}</p> : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cinema-short-desc" className={LABEL_CLASS}>Short Description *</label>
              <textarea
                id="cinema-short-desc"
                rows={2}
                required
                value={values.shortDescription}
                onChange={(e) => update('shortDescription', e.target.value)}
                aria-invalid={Boolean(errors.shortDescription)}
                className={INPUT_CLASS}
              />
              {errors.shortDescription ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.shortDescription}</p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cinema-desc" className={LABEL_CLASS}>Description *</label>
              <textarea
                id="cinema-desc"
                rows={3}
                required
                value={values.description}
                onChange={(e) => update('description', e.target.value)}
                aria-invalid={Boolean(errors.description)}
                className={INPUT_CLASS}
              />
              {errors.description ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.description}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="cinema-short-code" className={LABEL_CLASS}>Short Code (Unique)</label>
              <input
                id="cinema-short-code"
                type="text"
                value={values.shortCode}
                onChange={(e) => update('shortCode', e.target.value)}
                aria-invalid={Boolean(errors.shortCode)}
                placeholder="e.g., lum"
                className={`${INPUT_CLASS} font-mono`}
              />
              {errors.shortCode ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.shortCode}</p> : null}
            </div>

            <div>
              <label htmlFor="cinema-timezone" className={LABEL_CLASS}>IANA Timezone</label>
              <input
                id="cinema-timezone"
                type="text"
                value={values.timezone}
                onChange={(e) => update('timezone', e.target.value)}
                aria-invalid={Boolean(errors.timezone)}
                className={`${INPUT_CLASS} font-mono`}
              />
              {errors.timezone ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.timezone}</p> : null}
            </div>

            <div>
              <label htmlFor="cinema-screen-summary" className={LABEL_CLASS}>Screen Summary</label>
              <input
                id="cinema-screen-summary"
                type="text"
                value={values.screenSummary}
                onChange={(e) => update('screenSummary', e.target.value)}
                placeholder="e.g., 2 screening rooms"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="cinema-aud-info" className={LABEL_CLASS}>Auditorium Info</label>
              <input
                id="cinema-aud-info"
                type="text"
                value={values.auditoriumInfo}
                onChange={(e) => update('auditoriumInfo', e.target.value)}
                placeholder="e.g., Tiered seating with 70mm projection"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cinema-amenities" className={LABEL_CLASS}>Amenities (comma-separated)</label>
              <input
                id="cinema-amenities"
                type="text"
                value={values.amenitiesText}
                onChange={(e) => update('amenitiesText', e.target.value)}
                aria-invalid={Boolean(errors.amenities)}
                placeholder="Wheelchair Access, Espresso Bar, Listening Lounge"
                className={INPUT_CLASS}
              />
              {errors.amenities ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.amenities}</p> : null}
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-[#202020]/15 bg-white p-5 shadow-[var(--shadow-paper-sm)] space-y-4">
            <h2 className="text-sm font-bold text-[#202020]">Venue Illustration</h2>
            <div className="aspect-[16/10] w-full rounded-xl border border-[#202020]/15 bg-[#E5DDCF] overflow-hidden flex items-center justify-center">
              {values.illustrationPath.trim() && !imgFailed ? (
                <img
                  src={values.illustrationPath.trim()}
                  alt={values.illustrationAlt.trim() || `${values.name.trim() || 'Cinema'} illustration`}
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-8 h-8 text-[#202020]/40" aria-hidden="true" />
              )}
            </div>

            <div>
              <label htmlFor="cinema-illustration-path" className={LABEL_CLASS}>Illustration Path or URL *</label>
              <input
                id="cinema-illustration-path"
                type="text"
                required
                value={values.illustrationPath}
                onChange={(e) => update('illustrationPath', e.target.value)}
                aria-invalid={Boolean(errors.illustrationPath)}
                className={INPUT_CLASS}
              />
              {errors.illustrationPath ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{errors.illustrationPath}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="cinema-illustration-alt" className={LABEL_CLASS}>Illustration Alt Text</label>
              <input
                id="cinema-illustration-alt"
                type="text"
                value={values.illustrationAlt}
                onChange={(e) => update('illustrationAlt', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {mode === 'edit' && existingCinema ? (
            <div className="rounded-2xl border border-[#202020]/15 bg-[#F5F1E9] p-5 space-y-1.5 text-xs text-[var(--text-secondary)]">
              <p className="font-extrabold uppercase tracking-[0.1em] text-[#202020]">Venue Summary</p>
              <p>Auditoriums: <strong className="text-[#202020]">{existingCinema.auditoriumCount}</strong></p>
              <p>Active physical seats: <strong className="text-[#202020]">{existingCinema.totalSeatCapacity}</strong></p>
              <p>Upcoming screenings: <strong className="text-[#202020]">{existingCinema.upcomingScreenings}</strong></p>
            </div>
          ) : null}
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#202020]/15 bg-white px-5 py-4 shadow-[var(--shadow-paper-sm)]">
        <p className="text-xs text-[var(--text-secondary)]">
          {isDirty ? 'Unsaved changes pending.' : 'No unsaved changes.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="md" onClick={handleCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="yellow" size="md" disabled={isSubmitting || (mode === 'edit' && !isDirty)}>
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Saving…
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                {mode === 'create' ? 'Create cinema' : 'Save changes'}
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
