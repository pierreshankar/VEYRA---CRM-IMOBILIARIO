import { AlertTriangle, X } from 'lucide-react';

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  previewText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  open,
  title,
  description,
  previewText,
  confirmLabel = 'Confirmar envio',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  if (!open) return null;

  const confirmClass =
    tone === 'danger'
      ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
      : tone === 'warning'
        ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
        : 'bg-[#147D8C] hover:bg-[#0F6572] text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 ${
                tone === 'danger'
                  ? 'text-[#DC2626]'
                  : tone === 'warning'
                    ? 'text-[#D97706]'
                    : 'text-[#147D8C]'
              }`}
            />
            <h3 id="confirm-action-title" className="text-base font-bold text-[#101828]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-[#475569] hover:bg-[#F5F7FA] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-sm text-[#475569] leading-relaxed">{description}</p>
          {previewText && (
            <div className="max-h-40 overflow-y-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#101828] whitespace-pre-line leading-relaxed">
              {previewText}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#101828] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${confirmClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
