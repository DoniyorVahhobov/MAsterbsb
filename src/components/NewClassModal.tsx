import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  GraduationCap,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  isJunkRowText,
  parseRosterAndDiagnostika,
  type ParsedDiagInfo,
} from '../utils/emaktabParser';

export interface NewClassPayload {
  clsName: string;
  students: string[];
  diagInfo: ParsedDiagInfo | null;
}

interface NewClassModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: NewClassPayload) => void;
}

export const NewClassModal: React.FC<NewClassModalProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const { tr } = useI18n();
  const [clsNum, setClsNum] = useState('5');
  const [clsLet, setClsLet] = useState('A');
  const [rosterText, setRosterText] = useState('');
  const [fileName, setFileName] = useState('');
  const [diagInfo, setDiagInfo] = useState<ParsedDiagInfo | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setClsNum('5');
      setClsLet('A');
      setRosterText('');
      setFileName('');
      setDiagInfo(null);
      setError('');
    }
  }, [open]);

  const parsedNames = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    rosterText.split('\n').forEach((line) => {
      const clean = line.trim().replace(/\s+/g, ' ');
      if (!clean || isJunkRowText(clean)) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    });
    return out;
  }, [rosterText]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseRosterAndDiagnostika(buf);
      if (!parsed.names.length) {
        setError(
          tr(
            'Tanlangan fayldan o‘quvchilar ro‘yxati topilmadi',
            'Список учеников в выбранном файле не найден'
          )
        );
        return;
      }
      setFileName(file.name);
      setRosterText(parsed.names.join('\n'));
      setDiagInfo(parsed.diagInfo);
      if (parsed.diagInfo?.cls) {
        const m = parsed.diagInfo.cls.match(/(\d{1,2})\s*-?\s*([A-Za-z])?/);
        if (m?.[1]) setClsNum(m[1]);
        if (m?.[2]) setClsLet(m[2].toUpperCase());
      }
    } catch {
      setError(
        tr(
          'Excel faylni o‘qib bo‘lmadi. Iltimos, .xlsx, .xls yoki .csv fayl tanlang.',
          'Не удалось прочитать файл Excel. Выберите файл .xlsx, .xls или .csv.'
        )
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsNum) {
      setError(tr('Sinf raqamini tanlang', 'Выберите номер класса'));
      return;
    }
    if (!clsLet) {
      setError(tr('Sinf harfini tanlang', 'Выберите букву класса'));
      return;
    }
    const clsName = `${clsNum}-${clsLet} Sinf`;
    onCreate({
      clsName,
      students: parsedNames,
      diagInfo,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#160a52]/65 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-class-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#ecebf3] bg-white shadow-2xl dark:border-[#2b2750] dark:bg-[#18152f]"
      >
        <div className="flex items-center justify-between border-b border-[#ecebf3] px-5 py-4 dark:border-[#2b2750]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="new-class-title"
                className="text-base font-extrabold text-[#16123a] dark:text-[#ecebff]"
              >
                {tr('Yangi sinf yaratish', 'Создать новый класс')}
              </h3>
              <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                {tr(
                  'Sinf raqami, harfi va o‘quvchilar ro‘yxatini kiriting',
                  'Укажите номер, букву класса и список учеников'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Yopish', 'Закрыть')}
            className="rounded-lg p-1.5 text-[#8a87a6] hover:bg-[#f3f2fb] hover:text-[#16123a] dark:hover:bg-[#221e40] dark:hover:text-[#ecebff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Sinf raqami', 'Номер класса')}
              </label>
              <select
                value={clsNum}
                onChange={(e) => setClsNum(e.target.value)}
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2.5 text-sm font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
              >
                <option value="">{tr('Tanlang', 'Выберите')}</option>
                {Array.from({ length: 11 }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>
                    {i + 1}-{tr('sinf', 'класс')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Sinf harfi', 'Буква класса')}
              </label>
              <select
                value={clsLet}
                onChange={(e) => setClsLet(e.target.value)}
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2.5 text-sm font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
              >
                <option value="">{tr('Tanlang', 'Выберите')}</option>
                {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr(
                  'O‘quvchilar ro‘yxatini yuklash (Excel yoki matn)',
                  'Загрузить список учеников (Excel или текст)'
                )}
              </label>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4f46e5] dark:text-[#8079ff]">
                <Users className="h-3.5 w-3.5" />
                {parsedNames.length} {tr('ta o‘quvchi', 'уч.')}
              </span>
            </div>

            <label className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#cfcdea] bg-[#f5f4fd]/50 p-3.5 transition-colors hover:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]/40">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <FileSpreadsheet className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#16123a] dark:text-[#ecebff]">
                    {fileName || tr('eMaktab Excel faylini yuklash', 'Загрузить файл Excel из eMaktab')}
                  </div>
                  <div className="text-[11px] text-[#8a87a6] dark:text-[#9d9abb]">
                    {tr('.xlsx, .xls yoki .csv formatida', 'В формате .xlsx, .xls или .csv')}
                  </div>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#4f46e5] px-3 py-1.5 text-xs font-bold text-white">
                <Upload className="h-3.5 w-3.5" />
                {tr('Yuklash', 'Загрузить')}
              </span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                hidden
                onChange={handleFileChange}
              />
            </label>

            <textarea
              rows={5}
              value={rosterText}
              onChange={(e) => setRosterText(e.target.value)}
              placeholder={tr(
                'Har bir qatorga bittadan o‘quvchi F.I.SH. yozing yoki Excel ustunidan nusxalab qo‘ying:\nAzizov Anvar\nKarimova Madina',
                'Введите по одному Ф.И.О. ученика на строку или вставьте из Excel:\nАзизов Анвар\nКаримова Мадина'
              )}
              className="w-full rounded-xl border border-[#ecebf3] bg-white p-3 text-sm font-medium text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#ecebf3] pt-4 dark:border-[#2b2750]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#ecebf3] px-4 py-2.5 text-xs font-bold text-[#5d5a78] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#bbb8d6] dark:hover:bg-[#221e40]"
            >
              {tr('Bekor qilish', 'Отмена')}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#4f46e5] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#4338ca]"
            >
              {tr('Sinfni yaratish', 'Создать класс')} ({clsNum && clsLet ? `${clsNum}-${clsLet}` : '—'})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
