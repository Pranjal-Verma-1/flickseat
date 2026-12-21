import { AlertCircle, ArrowLeft, Info, Loader2, Save } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import {
  ADMIN_AUDITORIUM_FORMATS,
  AdminCinemaApiError,
  adminCinemasClient,
  buildCreateAuditoriumPayload,
  validateCreateAuditoriumValues,
  type CreateAdminAuditoriumFormValues,
} from '../lib/adminCinemasClient';
import { usePageTitle } from '../lib/usePageTitle';

const INPUT_CLASS =
  'w-full rounded-[10px] border border-[#202020]/25 bg-white px-3.5 py-2.5 text-sm text-[#202020] focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B]';
const LABEL_CLASS = 'block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5';

function AdminAuditoriumCreateContent({ cinemaId }: { cinemaId: string }) {
  const navigate = useNavigate();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();

  const [values, setValues] = useState<CreateAdminAuditoriumFormValues>({
    code: '',
    name: '',
    totalRows: '6',
    seatsPerRow: '10',
    aisleAfterSeat: '5',
    supportedFormats: ['2D'],
  });
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const previewRows = Number(values.totalRows);
  const previewCols = Number(values.seatsPerRow);
  const previewTotal =
    Number.isInteger(previewRows) && previewRows > 0 && Number.isInteger(previewCols) && previewCols > 0
      ? previewRows * previewCols
      : null;

  const toggleFormat = (fmt: string) => {
    setValues((prev) => ({
      ...prev,
      supportedFormats: prev.supportedFormats.includes(fmt)
        ? prev.supportedFormats.filter((x) => x !== fmt)
        : [...prev.supportedFormats, fmt],
    }));
    setClientErrors((prev) => {
      if (!prev.supportedFormats) return prev;
      const copy = { ...prev };
      delete copy.supportedFormats;
      return copy;
    });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    const errs = validateCreateAuditoriumValues(values);
    if (Object.keys(errs).length > 0) {
      setClientErrors(errs);
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setServerError(null);
    try {
      const created = await adminCinemasClient.createAuditorium(
        cinemaId,
        buildCreateAuditoriumPayload(values),
        { ensureCsrfToken, clearCsrfToken },
      );
      navigate(
        `/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/${encodeURIComponent(created.code)}/edit`,
        {
          replace: true,
          state: {
            notice: `Created "${created.name}" (${created.code}) with ${created.physicalSeatCount} physical seats provisioned automatically.`,
          },
        },
      );
    } catch (err) {
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setServerError(
        err instanceof AdminCinemaApiError ? err.message : 'Unable to create auditorium.',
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
          to={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Auditoriums
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            Create Auditorium
          </h1>
          <Sticker tone="lime" shape="stamp" rotation={-1}>
            Auto-Provisioned
          </Sticker>
        </div>
      </header>

      <div role="note" className="rounded-xl border border-[#202020]/20 bg-[#FFF43B]/35 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#202020]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Physical seats are provisioned automatically by the backend in the same transaction after you submit.
          Geometry (rows, seats per row, and aisle position) cannot be modified after creation.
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
            <div>
              <label htmlFor="audi-code" className={LABEL_CLASS}>Auditorium Code *</label>
              <input
                id="audi-code"
                type="text"
                required
                value={values.code}
                onChange={(e) => {
                  setValues((v) => ({ ...v, code: e.target.value.toUpperCase() }));
                  setClientErrors((p) => { const c = { ...p }; delete c.code; return c; });
                }}
                placeholder="HALL-01"
                className={`${INPUT_CLASS} font-mono`}
              />
              {clientErrors.code ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.code}</p> : null}
            </div>

            <div>
              <label htmlFor="audi-name" className={LABEL_CLASS}>Auditorium Name *</label>
              <input
                id="audi-name"
                type="text"
                required
                value={values.name}
                onChange={(e) => {
                  setValues((v) => ({ ...v, name: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.name; return c; });
                }}
                placeholder="Screen One"
                className={INPUT_CLASS}
              />
              {clientErrors.name ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.name}</p> : null}
            </div>

            <div>
              <label htmlFor="audi-rows" className={LABEL_CLASS}>Total Rows (1–26) *</label>
              <input
                id="audi-rows"
                type="number"
                min={1}
                max={26}
                required
                value={values.totalRows}
                onChange={(e) => {
                  setValues((v) => ({ ...v, totalRows: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.totalRows; return c; });
                }}
                className={INPUT_CLASS}
              />
              {clientErrors.totalRows ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.totalRows}</p> : null}
            </div>

            <div>
              <label htmlFor="audi-cols" className={LABEL_CLASS}>Seats Per Row (1–40) *</label>
              <input
                id="audi-cols"
                type="number"
                min={1}
                max={40}
                required
                value={values.seatsPerRow}
                onChange={(e) => {
                  setValues((v) => ({ ...v, seatsPerRow: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.seatsPerRow; return c; });
                }}
                className={INPUT_CLASS}
              />
              {clientErrors.seatsPerRow ? <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.seatsPerRow}</p> : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="audi-aisle" className={LABEL_CLASS}>Aisle After Seat (optional)</label>
              <input
                id="audi-aisle"
                type="number"
                min={0}
                value={values.aisleAfterSeat}
                onChange={(e) => {
                  setValues((v) => ({ ...v, aisleAfterSeat: e.target.value }));
                  setClientErrors((p) => { const c = { ...p }; delete c.aisleAfterSeat; return c; });
                }}
                placeholder="Leave blank for no aisle"
                className={INPUT_CLASS}
              />
              {clientErrors.aisleAfterSeat ? (
                <p className="mt-1 text-xs font-semibold text-[#b91c1c]">{clientErrors.aisleAfterSeat}</p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <fieldset>
                <legend className={LABEL_CLASS}>Supported Formats *</legend>
                <div className="flex flex-wrap gap-2.5">
                  {ADMIN_AUDITORIUM_FORMATS.map((fmt) => {
                    const checked = values.supportedFormats.includes(fmt);
                    return (
                      <label
                        key={fmt}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                          checked
                            ? 'bg-[#FFF43B] border-[#202020] text-[#202020]'
                            : 'bg-white border-[#202020]/25 text-[var(--text-secondary)]'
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
                {clientErrors.supportedFormats ? (
                  <p className="mt-1.5 text-xs font-semibold text-[#b91c1c]">{clientErrors.supportedFormats}</p>
                ) : null}
              </fieldset>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-[#202020]/10">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => navigate(`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="yellow" size="md" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Provisioning…
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" aria-hidden="true" />
                  Create auditorium
                </>
              )}
            </Button>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-2xl border border-[#202020]/15 bg-[#F5F1E9] p-5 space-y-3 h-fit">
          <h2 className="text-sm font-bold text-[#202020]">Geometry Preview (Read-Only)</h2>
          <dl className="space-y-2 text-xs text-[var(--text-secondary)]">
            <div className="flex justify-between">
              <dt>Rows</dt>
              <dd className="font-bold text-[#202020]">{Number.isInteger(previewRows) && previewRows > 0 ? previewRows : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Seats per row</dt>
              <dd className="font-bold text-[#202020]">{Number.isInteger(previewCols) && previewCols > 0 ? previewCols : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Aisle after seat</dt>
              <dd className="font-bold text-[#202020]">{values.aisleAfterSeat.trim() || 'None'}</dd>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#202020]/15 text-sm">
              <dt className="font-bold text-[#202020]">Total seats to provision</dt>
              <dd className="font-extrabold text-[#202020]">{previewTotal ?? '—'}</dd>
            </div>
          </dl>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            Seats are assigned deterministically to CLASSIC, PREMIUM, and ROYAL tiers on the server.
          </p>
        </aside>
      </form>
    </div>
  );
}

export function AdminAuditoriumCreatePage() {
  const { cinemaId = '' } = useParams();
  usePageTitle('Create Auditorium · Admin');
  return (
    <AdminAccessGate returnPath={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/new`}>
      {() => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminAuditoriumCreateContent cinemaId={cinemaId} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
