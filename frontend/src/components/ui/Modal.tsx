import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Accessible modal dialog built on the native <dialog> element.
 * Handles top-layer stacking, focus containment, Esc dismissal, light dismiss,
 * overscroll containment, and focus restoration back to the triggering control.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (open) {
        onClose();
      }
    };

    // Light dismiss fallback for browsers without native closedby="any" (e.g., Safari)
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('close', handleClose);
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [open, onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={cn('flickseat-dialog w-full', className)}
    >
      <div className="ticket-shadow-wrap--elevated">
        <div className="ticket-mask-corners ticket-mask-corners-sm bg-white p-6 sm:p-8 text-[var(--text-primary)]">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h2
                id={titleId}
                className="text-xl sm:text-2xl font-extrabold tracking-[-0.025em] text-[var(--color-ink-black)]"
              >
                {title}
              </h2>
              {description && (
                <p
                  id={descriptionId}
                  className="font-serif text-[0.975rem] text-[var(--text-secondary)]"
                >
                  {description}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close modal"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] text-[var(--color-ink-black)] transition-colors hover:bg-[var(--color-paper-beige)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5">{children}</div>

          {footer && (
            <div className="mt-6 pt-4 border-t border-dashed border-[var(--border-strong)] flex flex-wrap items-center justify-end gap-3">
              {footer}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
