import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Download,
  FileText,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { SIFAT_PERIODS, SUBJECTS } from '../constants';
import { useI18n } from '../i18n';
import type { SifatState } from '../types';
import {
  computeSifatData,
  generateSifatAutoNote,
  getSifatMetricName,
  parseSifatNum,
} from '../utils/calculations';
import { exportSifatPdf, renderSifatPageCanvas } from '../utils/exporters';

interface SifatViewProps {
  sifat: SifatState;
  schoolName: string;
  onChange: (updater: (prev: SifatState) => SifatState) => void;
  onToast: (msg: string) => void;
}

const PLACEHOLDER_CLASSES = ['5-A', '5-B', '6-A', '6-B', '7-A', '7-B', '8-A', '8-B'];

export const SifatView: React.FC<SifatViewProps> = ({
  sifat,
  schoolName,
  onChange,
  onToast,
}) => {
  const { tr, tSubject, tSifatPeriod } = useI18n();
  const [previewSrc, setPreviewSrc] = useState<string>('');

  const computed = useMemo(() => computeSifatData(sifat), [sifat]);
  const activeNote = useMemo(() => {
    if (sifat.noteAuto || !sifat.note) {
      return generateSifatAutoNote(sifat, computed);
    }
    return sifat.note;
  }, [sifat, computed]);

  const hasInvalidValue = useMemo(
    () => sifat.rows.some((r) => r.v.some((x) => Number.isNaN(parseSifatNum(x)))),
    [sifat.rows]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const cv = renderSifatPageCanvas(sifat, schoolName, activeNote, 1.1);
        setPreviewSrc(cv.toDataURL('image/png'));
      } catch {
        // ignore render glitch during rapid typing
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [sifat, schoolName, activeNote]);

  const subjectOptions = useMemo(() => {
    if (sifat.sub && !SUBJECTS.includes(sifat.sub)) {
      return [sifat.sub, ...SUBJECTS];
    }
    return SUBJECTS;
  }, [sifat.sub]);

  const handleDownloadPdf = () => {
    try {
      exportSifatPdf(sifat, schoolName, activeNote);
      onToast(tr('Fayl saqlandi', 'Файл сохранён'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr("PDF yaratib bo'lmadi", 'Не удалось создать PDF')
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          {tr('Sifat tahlili', 'Анализ качества')}
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          {tr(
            'Sinflar foizini yozing — diagramma, natijalar jadvali va metodik xulosa bitta A4 sahifada tayyor bo‘ladi.',
            'Введите проценты по классам — диаграмма, таблица и методический вывод будут готовы на одном листе A4.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-5 xl:col-span-7">
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Ma’lumotlar', 'Данные')}
                </h3>
                <p className="text-xs text-[#8a87a6]">
                  {tr('Hujjat sarlavhasi va imzo', 'Заголовок документа и подпись')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Fan', 'Предмет')}
                </label>
                <select
                  value={sifat.sub}
                  onChange={(e) => onChange((p) => ({ ...p, sub: e.target.value }))}
                  className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                >
                  <option value="">{tr('Tanlang', 'Выберите')}</option>
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {tSubject(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Davr', 'Период')}
                </label>
                <select
                  value={sifat.period}
                  onChange={(e) => onChange((p) => ({ ...p, period: e.target.value }))}
                  className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                >
                  {SIFAT_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {tSifatPeriod(p)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Fan o‘qituvchisi (ism familiya)', 'Учитель-предметник (Ф.И.О.)')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={sifat.teacher}
                  onChange={(e) => onChange((p) => ({ ...p, teacher: e.target.value }))}
                  placeholder={tr('Masalan: Karimova Dilnoza', 'Например: Каримова Дилноза')}
                  className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Ko‘rsatkich', 'Показатель')}
                </label>
                <select
                  value={sifat.metric}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      metric: e.target.value === 'ozl' ? 'ozl' : 'sifat',
                      noteAuto: true,
                    }))
                  }
                  className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                >
                  <option value="sifat">{tr('Sifat («5» + «4»)', 'Качество («5» + «4»)')}</option>
                  <option value="ozl">
                    {tr('O‘zlashtirish («5» + «4» + «3»)', 'Успеваемость («5» + «4» + «3»)')}
                  </option>
                </select>
              </div>
            </div>

            <div className="mt-3.5">
              <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Sarlavha (ixtiyoriy)', 'Заголовок (необязательно)')}
              </label>
              <input
                type="text"
                maxLength={90}
                value={sifat.title}
                onChange={(e) => onChange((p) => ({ ...p, title: e.target.value }))}
                placeholder={`${getSifatMetricName(sifat.metric)} KO‘RSATKICHLARI`}
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-[#f5f4fd] p-1 dark:bg-[#221e40]">
                <button
                  type="button"
                  onClick={() => onChange((p) => ({ ...p, chart: 'v' }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                    sifat.chart === 'v'
                      ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                      : 'text-[#5d5a78] dark:text-[#9d9abb]'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  {tr('Tik ustunlar', 'Вертикальная')}
                </button>
                <button
                  type="button"
                  onClick={() => onChange((p) => ({ ...p, chart: 'h' }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                    sifat.chart === 'h'
                      ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                      : 'text-[#5d5a78] dark:text-[#9d9abb]'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5 rotate-90" />
                  {tr('Yotiq chiziqlar', 'Горизонтальная')}
                </button>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#16123a] dark:text-[#ecebff]">
                <input
                  type="checkbox"
                  checked={sifat.arrows}
                  onChange={(e) => onChange((p) => ({ ...p, arrows: e.target.checked }))}
                  className="h-4 w-4 rounded accent-[#4f46e5]"
                />
                {tr('O‘zgarish strelkalari ↑↓', 'Стрелки динамики ↑↓')}
              </label>
            </div>
          </div>

          {/* Sinflar va foizlar */}
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Percent className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Sinflar va foizlar', 'Классы и проценты')}
                </h3>
                <p className="text-xs text-[#8a87a6]">
                  {tr(
                    'Masalan: 5-A — BSB 75, CHSB 68. Bo‘sh katak «—» bo‘lib chiqadi.',
                    'Например: 5-A — BSB 75, CHSB 68. Пустая ячейка отобразится как «—».'
                  )}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="pb-2 pr-2 text-left text-xs font-bold text-[#5d5a78]">
                      {tr('Sinf', 'Класс')}
                    </th>
                    {sifat.cols.map((col, ci) => (
                      <th key={ci} className="pb-2 pr-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            maxLength={16}
                            value={col}
                            onChange={(e) => {
                              const v = e.target.value;
                              onChange((p) => {
                                const cols = [...p.cols];
                                cols[ci] = v;
                                return { ...p, cols };
                              });
                            }}
                            className="w-full min-w-[85px] rounded-lg border border-[#ecebf3] bg-[#f5f4fd] px-2.5 py-1.5 text-center text-xs font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                          />
                          {sifat.cols.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onChange((p) => ({
                                  ...p,
                                  cols: p.cols.filter((_, i) => i !== ci),
                                  rows: p.rows.map((r) => ({
                                    ...r,
                                    v: r.v.filter((_, i) => i !== ci),
                                  })),
                                }))
                              }
                              title={tr("Ustunni o'chirish", 'Удалить столбец')}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="w-8 pb-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ecebf3] dark:divide-[#2b2750]">
                  {sifat.rows.map((row, ri) => (
                    <tr key={ri}>
                      <td className="py-1.5 pr-2">
                        <input
                          type="text"
                          maxLength={20}
                          value={row.c}
                          placeholder={PLACEHOLDER_CLASSES[ri] || tr('Sinf', 'Класс')}
                          onChange={(e) => {
                            const v = e.target.value;
                            onChange((p) => {
                              const rows = p.rows.map((r, idx) =>
                                idx === ri ? { ...r, c: v } : r
                              );
                              return { ...p, rows };
                            });
                          }}
                          className="w-24 rounded-lg border border-[#ecebf3] bg-white px-2.5 py-1.5 text-sm font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                        />
                      </td>
                      {sifat.cols.map((_c, ci) => (
                        <td key={ci} className="py-1.5 pr-2">
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              maxLength={6}
                              value={row.v[ci] ?? ''}
                              placeholder="—"
                              onChange={(e) => {
                                const v = e.target.value;
                                onChange((p) => {
                                  const rows = p.rows.map((r, idx) => {
                                    if (idx !== ri) return r;
                                    const nextV = [...r.v];
                                    nextV[ci] = v;
                                    return { ...r, v: nextV };
                                  });
                                  return { ...p, rows };
                                });
                              }}
                              className="w-full rounded-lg border border-[#ecebf3] bg-white py-1.5 pl-2.5 pr-6 text-center font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                            />
                            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[#8a87a6]">
                              %
                            </span>
                          </div>
                        </td>
                      ))}
                      <td className="py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onChange((p) => ({
                              ...p,
                              rows: p.rows.filter((_, idx) => idx !== ri),
                            }))
                          }
                          title={tr("Sinfni o'chirish", 'Удалить класс')}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (sifat.rows.length >= 8) {
                    onToast(tr("Bitta A4 ga ko'pi bilan 8 ta sinf", 'Не более 8 классов на один лист A4'));
                    return;
                  }
                  onChange((p) => ({
                    ...p,
                    rows: [...p.rows, { c: '', v: p.cols.map(() => '') }],
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3f2fb] px-3.5 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr('Sinf qo‘shish', 'Добавить класс')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sifat.cols.length >= 4) {
                    onToast(tr("Ko'pi bilan 4 ta ustun", 'Не более 4 столбцов'));
                    return;
                  }
                  onChange((p) => ({
                    ...p,
                    cols: [...p.cols, p.cols.length === 2 ? 'II-BSB' : tr('Ustun', 'Столбец')],
                    rows: p.rows.map((r) => ({ ...r, v: [...r.v, ''] })),
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#ecebff]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr('Ustun qo‘shish', 'Добавить столбец')}
              </button>
            </div>

            {hasInvalidValue && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                {tr(
                  'Foiz 0 dan 100 gacha bo‘lishi kerak. Noto‘g‘ri yozilgan katak hujjatda «—» bo‘lib chiqadi.',
                  'Процент должен быть от 0 до 100. Некорректное значение отобразится как «—».'
                )}
              </div>
            )}
          </div>

          {/* Metodik xulosa */}
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                  <Pencil className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                    {tr('Metodik xulosa', 'Методический вывод')}
                  </h3>
                  <p className="text-xs text-[#8a87a6]">
                    {tr(
                      'Raqamlarga qarab o‘zi yoziladi — xohlasangiz tahrirlang',
                      'Формируется автоматически по цифрам — можно отредактировать'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange((p) => ({
                    ...p,
                    noteAuto: true,
                    note: '',
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-[#f5f4fd] dark:border-[#2b2750] dark:text-[#8079ff]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {tr('Qayta yozish', 'Пересоздать')}
              </button>
            </div>
            <textarea
              rows={5}
              value={activeNote}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  note: e.target.value,
                  noteAuto: false,
                }))
              }
              className="w-full rounded-xl border border-[#ecebf3] bg-white p-3 text-sm text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
            />
          </div>
        </div>

        {/* Right Live A4 Preview */}
        <div className="xl:col-span-5">
          <div className="sticky top-20 rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                    {tr('Ko‘rinishi', 'Предпросмотр')}
                  </h3>
                  <p className="text-xs text-[#8a87a6]">
                    {tr('A4 · tik varaq', 'A4 · книжный лист')}
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#ecebf3] bg-[#f5f4fd] p-2 dark:border-[#2b2750] dark:bg-[#221e40]">
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt={tr('Sifat tahlili hujjati ko‘rinishi', 'Предпросмотр анализа качества')}
                  className="mx-auto w-full rounded-lg bg-white shadow-sm"
                />
              ) : (
                <div className="py-24 text-center text-xs text-[#8a87a6]">
                  {tr('Ko‘rinish tayyorlanmoqda...', 'Подготовка предпросмотра...')}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#fde047] py-3 text-sm font-extrabold text-[#16123a] shadow-sm transition-colors hover:bg-amber-300"
            >
              <Download className="h-4 w-4" />
              {tr('PDF yuklab olish', 'Скачать PDF')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
