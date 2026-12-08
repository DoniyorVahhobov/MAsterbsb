import React, { useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FolderOpen,
  History,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { ClassHistoryEntry, ClassRecord } from '../types';
import {
  buildClassDataForHistoryEntry,
  getClassName,
} from '../utils/calculations';
import {
  exportBsbOrChsbExcel,
  exportBsbPdf,
  exportChsbPdf,
} from '../utils/exporters';

interface ClassHistoryModalProps {
  open: boolean;
  record: ClassRecord | null;
  onClose: () => void;
  onOpenEntry: (classId: string, entry: ClassHistoryEntry) => void;
  onDeleteEntry: (classId: string, entryId: string) => void;
  onToast: (msg: string) => void;
}

export const ClassHistoryModal: React.FC<ClassHistoryModalProps> = ({
  open,
  record,
  onClose,
  onOpenEntry,
  onDeleteEntry,
  onToast,
}) => {
  const { lang, tr, tQuarter } = useI18n();
  const [filter, setFilter] = useState<'all' | 'bsb' | 'chsb'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open || !record) return null;

  const list = (record.data.history || []).filter(
    (h) => filter === 'all' || h.mode === filter
  );
  const className = getClassName(record.data, lang);

  const runDirectExport = async (
    entry: ClassHistoryEntry,
    kind: 'pdf' | 'xlsx'
  ) => {
    try {
      setBusyId(`${entry.id}-${kind}`);
      const snap = buildClassDataForHistoryEntry(record.data, entry);
      if (kind === 'pdf') {
        if (entry.mode === 'bsb') await exportBsbPdf(snap, 'j');
        else await exportChsbPdf(snap);
      } else {
        await exportBsbOrChsbExcel(snap, entry.mode, 'jadval');
      }
      onToast(tr('Fayl yuklab olindi', 'Файл скачан'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr("Faylni yaratib bo'lmadi", 'Не удалось создать файл')
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#160a52]/65 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#ecebf3] bg-white shadow-2xl dark:border-[#2b2750] dark:bg-[#18152f]"
      >
        <div className="flex items-center justify-between border-b border-[#ecebf3] px-5 py-4 dark:border-[#2b2750]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#16123a] dark:text-[#ecebff]">
                {className} — {tr('BSB va CHSB tarixi', 'История BSB и CHSB')}
              </h3>
              <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                {tr(
                  'Saqlangan barcha nazorat ishlari shu yerda ko‘rinadi',
                  'Все сохранённые работы отображаются здесь'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Yopish', 'Закрыть')}
            className="rounded-lg p-1.5 text-[#8a87a6] hover:bg-[#f3f2fb] hover:text-[#16123a] dark:hover:bg-[#221e40]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 border-b border-[#ecebf3] px-5 py-3 dark:border-[#2b2750]">
          <div className="inline-flex rounded-xl bg-[#f5f4fd] p-1 dark:bg-[#221e40]">
            {[
              { id: 'all', label: tr('Barchasi', 'Все') },
              { id: 'bsb', label: 'BSB' },
              { id: 'chsb', label: 'CHSB' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as 'all' | 'bsb' | 'chsb')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  filter === tab.id
                    ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                    : 'text-[#5d5a78] dark:text-[#9d9abb]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="tabular-nums text-xs font-bold text-[#8a87a6]">
            {list.length} {tr('ta yozuv', 'зап.')}
          </span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#ecebf3] py-12 text-center dark:border-[#2b2750]">
              <p className="text-sm font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr(
                  'Hozircha saqlangan BSB yoki CHSB tarixi yo‘q',
                  'Сохранённой истории BSB или CHSB пока нет'
                )}
              </p>
              <p className="mt-1 text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                {tr(
                  'BSB yoki CHSB bo‘limida ballarni kiritib, «Tarixga saqlash» yoki PDF/Excel yuklab oling.',
                  'Введите баллы в разделе BSB/CHSB и нажмите «Сохранить в историю» или скачайте PDF/Excel.'
                )}
              </p>
            </div>
          ) : (
            list.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ecebf3] bg-[#faf9ff] p-4 dark:border-[#2b2750] dark:bg-[#221e40]/60"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      entry.mode === 'bsb'
                        ? 'bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/70 dark:text-[#8079ff]'
                        : 'bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400'
                    }`}
                  >
                    {entry.mode === 'bsb' ? (
                      <ClipboardCheck className="h-4 w-4" />
                    ) : (
                      <BarChart3 className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-[#16123a] dark:text-[#ecebff]">
                      {entry.title}
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-[#5d5a78] dark:text-[#bbb8d6]">
                      {[
                        entry.quarter ? tQuarter(entry.quarter) : '',
                        entry.date,
                        `${entry.studentCount} ${tr('o‘quvchi', 'уч.')}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div className="mt-1 tabular-nums text-xs font-bold text-[#4f46e5] dark:text-[#8079ff]">
                      {tr('O‘rtacha', 'Средний')}: {entry.avgPercent}% ·{' '}
                      {tr('Sifat', 'Качество')}: {entry.sifatPercent}% ·{' '}
                      {tr('O‘zlashtirish', 'Успев.')}: {entry.ozlPercent}%
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenEntry(record.id, entry)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4f46e5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4338ca]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    {tr('Ochish', 'Открыть')}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyId}
                    onClick={() => runDirectExport(entry, 'pdf')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#ecebf3] bg-white px-2.5 py-1.5 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4f46e5]" />
                    PDF
                  </button>
                  <button
                    type="button"
                    disabled={!!busyId}
                    onClick={() => runDirectExport(entry, 'xlsx')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#ecebf3] bg-white px-2.5 py-1.5 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(record.id, entry.id)}
                    title={tr('Tarixdan o‘chirish', 'Удалить из истории')}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#ecebf3] bg-white text-rose-600 hover:bg-rose-50 dark:border-[#2b2750] dark:bg-[#18152f] dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
