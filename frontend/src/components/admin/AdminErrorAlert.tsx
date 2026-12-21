import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';

interface AdminErrorAlertProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Semantic crimson error banner for admin screens so errors remain clearly
 * distinct from FlickSeat's yellow DEMO advisory notes.
 */
export function AdminErrorAlert({
  title,
  message,
  onRetry,
  retryLabel = 'Retry',
  compact = false,
  className = '',
}: AdminErrorAlertProps) {
  if (compact) {
    return (
      <div
        role="alert"
        className={`rounded-xl border-2 border-[#991B1B] bg-[#FEF2F2] px-4 py-3.5 flex items-start gap-2.5 text-sm text-[#7F1D1D] ${className}`.trim()}
      >
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#991B1B]" aria-hidden="true" />
        <div className="space-y-1 min-w-0">
          {title ? <p className="font-bold text-[#7F1D1D]">{title}</p> : null}
          <p>{message}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={`rounded-2xl border-2 border-[#991B1B] bg-[#FEF2F2] p-5 space-y-3 text-[#7F1D1D] ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5 text-sm">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#991B1B]" aria-hidden="true" />
        <div className="space-y-1 min-w-0">
          {title ? <p className="font-bold text-[#7F1D1D]">{title}</p> : null}
          <p>{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="min-h-11"
          onClick={onRetry}
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
