import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface ConfirmModalProps {
  open: boolean;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
}) => {
  const { tr } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#160a52]/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#ecebf3] bg-white p-6 shadow-2xl dark:border-[#2b2750] dark:bg-[#18152f]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                danger
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
                  : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
              {tr('Tasdiqlash', 'Подтверждение')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={tr('Yopish', 'Закрыть')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8a87a6] hover:bg-[#f3f2fb] hover:text-[#16123a] dark:hover:bg-[#221e40] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-6 text-sm leading-relaxed text-[#5d5a78] dark:text-[#bbb8d6]">{message}</p>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#ecebf3] bg-white px-4 py-2 text-sm font-semibold text-[#16123a] transition-colors hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff] dark:hover:bg-[#2b2750]"
          >
            {tr('Bekor qilish', 'Отмена')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-bold text-white transition-colors ${
              danger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#4f46e5] hover:bg-[#4338ca]'
            }`}
          >
            {confirmLabel || tr('Ha, davom etish', 'Да, продолжить')}
          </button>
        </div>
      </div>
    </div>
  );
};
