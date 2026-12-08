import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { QUARTERS, SUBJECTS } from '../constants';
import { useI18n } from '../i18n';
import type { NatijalarState } from '../types';
import { fmt1, getGrade } from '../utils/calculations';
import { parseNatijalarJournal } from '../utils/emaktabParser';
import { exportNatijalarExcel, exportNatijalarPdf } from '../utils/exporters';

interface NatijalarViewProps {
  natijalar: NatijalarState;
  thresholds: [number, number, number];
  onChange: (updater: (prev: NatijalarState) => NatijalarState) => void;
  onToast: (msg: string) => void;
  onAskConfirm: (msg: string, action: () => void, danger?: boolean) => void;
}

export const NatijalarView: React.FC<NatijalarViewProps> = ({
  natijalar,
  thresholds,
  onChange,
  onToast,
  onAskConfirm,
}) => {
  const { tr, tSubject, tQuarter } = useI18n();
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const maxTotal = useMemo(
    () => natijalar.columns.reduce((acc, c) => acc + (c.max || 0), 0),
    [natijalar.columns]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return natijalar.rows;
    return natijalar.rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [natijalar.rows, search]);

  const stats = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0 };
    let sumTotal = 0;
    natijalar.rows.forEach((r) => {
      let rowSum = 0;
      natijalar.columns.forEach((col) => {
        const v = Number(r.scores[col.key]);
        if (isFinite(v)) rowSum += v;
      });
      sumTotal += rowSum;
      const pctVal = maxTotal > 0 ? (rowSum / maxTotal) * 100 : 0;
      const g = (r.grade as 5 | 4 | 3 | 2) ?? (maxTotal > 0 ? getGrade(pctVal, thresholds) : 2);
      if (g === 5 || g === 4 || g === 3 || g === 2) counts[g]++;
    });
    const n = natijalar.rows.length || 1;
    return {
      counts,
      avgScore: natijalar.rows.length ? sumTotal / n : 0,
      avgPct: natijalar.rows.length && maxTotal > 0 ? ((sumTotal / n) / maxTotal) * 100 : 0,
      ozl: natijalar.rows.length
        ? Math.round(((counts[5] + counts[4] + counts[3]) / n) * 100)
        : 0,
      sifat: natijalar.rows.length ? Math.round(((counts[5] + counts[4]) / n) * 100) : 0,
    };
  }, [natijalar.rows, natijalar.columns, maxTotal, thresholds]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseNatijalarJournal(buf);
      onChange((prev) => ({
        ...prev,
        cls: parsed.cls || prev.cls,
        sub: parsed.sub || prev.sub,
        quarter: parsed.quarter || prev.quarter,
        teacher: parsed.teacher || prev.teacher,
        year: parsed.year || prev.year,
        columns: parsed.columns,
        rows: parsed.rows,
      }));
      onToast(
        tr(
          `${parsed.rows.length} ta o‘quvchi natijasi yuklandi`,
          `Загружены результаты ${parsed.rows.length} учеников`
        )
      );
    } catch {
      onToast(tr("Faylni o'qib bo'lmadi", 'Не удалось прочитать файл'));
    } finally {
      e.target.value = '';
    }
  };

  const handleAddStudent = () => {
    const clean = newName.trim().replace(/\s+/g, ' ');
    if (clean.length < 3) {
      onToast(tr('Familiya va ismni kiriting', 'Введите фамилию и имя'));
      return;
    }
    onChange((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        {
          id: Date.now(),
          name: clean,
          scores: {},
          fb: null,
          grade: null,
        },
      ],
    }));
    setNewName('');
  };

  const handleExportExcel = async () => {
    try {
      setBusy(true);
      await exportNatijalarExcel(natijalar);
      onToast(tr('Excel fayl saqlandi', 'Файл Excel сохранён'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr("Excel yaratib bo'lmadi", 'Не удалось создать Excel')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    try {
      setBusy(true);
      await exportNatijalarPdf(natijalar, thresholds);
      onToast(tr('PDF fayl saqlandi', 'Файл PDF сохранён'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr("PDF yaratib bo'lmadi", 'Не удалось создать PDF')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          {tr('Natijalar jadvali', 'Таблица результатов')}
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          {tr(
            'eMaktab fan jurnalidan BSB, CHSB, jami ball va baholarni bir zumda tahlil qiling hamda Excel/PDF ga chiqaring.',
            'Мгновенно анализируйте BSB, CHSB, итоговые баллы и оценки из журнала eMaktab и выгружайте в Excel/PDF.'
          )}
        </p>
      </div>

      {/* Upload & Meta Card */}
      <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label className="flex h-full cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#cfcdea] bg-[#f5f4fd]/40 p-4 transition-colors hover:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]/40">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                    {tr('eMaktab jurnalini yuklash', 'Загрузить журнал eMaktab')}
                  </div>
                  <div className="text-xs text-[#8a87a6]">
                    {tr(
                      '.xlsx, .xls yoki .csv — avtomatik hisoblaydi',
                      '.xlsx, .xls или .csv — расчёт автоматически'
                    )}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-bold text-white">
                <Upload className="h-3.5 w-3.5" />
                {tr('Tanlash', 'Выбрать')}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                hidden
                onChange={handleFileUpload}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Sinf', 'Класс')}
              </label>
              <input
                type="text"
                value={natijalar.cls}
                onChange={(e) => onChange((p) => ({ ...p, cls: e.target.value }))}
                placeholder="7-A"
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Fan', 'Предмет')}
              </label>
              <select
                value={natijalar.sub}
                onChange={(e) => onChange((p) => ({ ...p, sub: e.target.value }))}
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
              >
                <option value="">{tr('Tanlang', 'Выберите')}</option>
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {tSubject(s)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Chorak', 'Четверть')}
              </label>
              <select
                value={natijalar.quarter}
                onChange={(e) => onChange((p) => ({ ...p, quarter: e.target.value }))}
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
              >
                {QUARTERS.map((q) => (
                  <option key={q} value={q}>
                    {tQuarter(q)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('O‘qituvchi', 'Учитель')}
              </label>
              <input
                type="text"
                value={natijalar.teacher}
                onChange={(e) => onChange((p) => ({ ...p, teacher: e.target.value }))}
                placeholder={tr('F.I.SH.', 'Ф.И.О.')}
                className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* KPI Metrics */}
      {natijalar.rows.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="tabular-nums text-xl font-extrabold text-[#16123a] dark:text-[#ecebff]">
              {natijalar.rows.length}
            </div>
            <div className="text-xs font-semibold text-[#8a87a6]">
              {tr('O‘quvchi soni', 'Учеников')}
            </div>
          </div>
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="tabular-nums text-xl font-extrabold text-[#4f46e5] dark:text-[#8079ff]">
              {fmt1(stats.avgPct)}%
            </div>
            <div className="text-xs font-semibold text-[#8a87a6]">
              {tr('O‘rtacha foiz', 'Средний %')}
            </div>
          </div>
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.ozl}%
            </div>
            <div className="text-xs font-semibold text-[#8a87a6]">
              {tr('O‘zlashtirish', 'Успеваемость')}
            </div>
          </div>
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.sifat}%
            </div>
            <div className="text-xs font-semibold text-[#8a87a6]">
              {tr('Sifat', 'Качество')}
            </div>
          </div>
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="tabular-nums text-base font-extrabold text-[#16123a] dark:text-[#ecebff]">
              {stats.counts[5]} / {stats.counts[4]} / {stats.counts[3]} / {stats.counts[2]}
            </div>
            <div className="text-xs font-semibold text-[#8a87a6]">
              {tr('5 · 4 · 3 · 2 baho', 'Оценки 5 · 4 · 3 · 2')}
            </div>
          </div>
        </div>
      )}

      {/* Main Data Table Card */}
      <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#ecebf3] pb-4 dark:border-[#2b2750]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              {tr('Excel yuklab olish', 'Скачать Excel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4338ca]"
            >
              <Download className="h-3.5 w-3.5" />
              {tr('PDF yuklab olish', 'Скачать PDF')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {natijalar.rows.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a87a6]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr('O‘quvchini qidirish...', 'Поиск ученика...')}
                  className="rounded-xl border border-[#ecebf3] bg-[#f5f4fd] py-1.5 pl-8 pr-3 text-xs font-semibold outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
                />
              </div>
            )}
            {natijalar.rows.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onAskConfirm(
                    tr(
                      'Natijalar jadvalidagi barcha ma’lumotlar o‘chirilsinmi?',
                      'Удалить все данные из таблицы результатов?'
                    ),
                    () => onChange((p) => ({ ...p, rows: [] })),
                    true
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {tr('Tozalash', 'Очистить')}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#ecebf3] dark:border-[#2b2750]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#f5f4fd] text-xs font-bold text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]">
                <th className="w-10 border-b border-r border-[#ecebf3] p-2.5 text-center dark:border-[#2b2750]">
                  №
                </th>
                <th className="min-w-[200px] border-b border-r border-[#ecebf3] px-3 py-2.5 text-left dark:border-[#2b2750]">
                  {tr('O‘quvchi F.I.SH.', 'Ф.И.О. ученика')}
                </th>
                {natijalar.columns.map((col, ci) => (
                  <th
                    key={col.key}
                    className="min-w-[95px] border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]"
                  >
                    <div>{col.label}</div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={col.max ?? ''}
                      placeholder="max"
                      onChange={(e) => {
                        const val = parseFloat(e.target.value.replace(',', '.'));
                        onChange((p) => {
                          const columns = p.columns.map((c, idx) =>
                            idx === ci ? { ...c, max: isFinite(val) ? val : null } : c
                          );
                          return { ...p, columns };
                        });
                      }}
                      className="mt-1 w-14 rounded-md border border-[#ecebf3] bg-white px-1 py-0.5 text-center font-mono text-[11px] font-bold text-[#16123a] outline-none dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                    />
                  </th>
                ))}
                <th className="min-w-[75px] border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]">
                  {tr('Jami', 'Итого')}
                </th>
                <th className="min-w-[75px] border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]">
                  {tr('Foiz', 'Процент')}
                </th>
                <th className="min-w-[65px] border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]">
                  {tr('Baho', 'Оценка')}
                </th>
                <th className="w-10 border-b border-[#ecebf3] p-2 text-center dark:border-[#2b2750]" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ecebf3] dark:divide-[#2b2750]">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={natijalar.columns.length + 6}
                    className="py-10 text-center text-xs text-[#8a87a6]"
                  >
                    <Table2 className="mx-auto mb-2 h-6 w-6 opacity-50" />
                    {tr(
                      'eMaktab Excel faylini yuklang yoki pastdan o‘quvchi qo‘shing.',
                      'Загрузите файл Excel из eMaktab или добавьте ученика ниже.'
                    )}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, rIdx) => {
                  let rowSum = 0;
                  natijalar.columns.forEach((col) => {
                    const v = Number(row.scores[col.key]);
                    if (isFinite(v)) rowSum += v;
                  });
                  const pctVal = maxTotal > 0 ? (rowSum / maxTotal) * 100 : 0;
                  const gr =
                    row.grade ?? (maxTotal > 0 ? getGrade(pctVal, thresholds) : null);

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#f5f4fd]/70 dark:hover:bg-[#221e40]/50"
                    >
                      <td className="border-r border-[#ecebf3] px-2 py-1.5 text-center font-mono text-xs text-[#8a87a6] tabular-nums dark:border-[#2b2750]">
                        {rIdx + 1}
                      </td>
                      <td className="border-r border-[#ecebf3] px-3 py-1.5 font-semibold text-[#16123a] dark:border-[#2b2750] dark:text-[#ecebff]">
                        {row.name}
                      </td>
                      {natijalar.columns.map((col) => {
                        const rawVal = row.scores[col.key];
                        return (
                          <td
                            key={col.key}
                            className="border-r border-[#ecebf3] p-1 text-center dark:border-[#2b2750]"
                          >
                            <input
                              type="text"
                              inputMode="decimal"
                              value={rawVal == null ? '' : rawVal}
                              onChange={(e) => {
                                const clean = e.target.value
                                  .replace(',', '.')
                                  .replace(/[^0-9.]/g, '');
                                onChange((p) => ({
                                  ...p,
                                  rows: p.rows.map((item) => {
                                    if (item.id !== row.id) return item;
                                    const num = clean === '' ? null : parseFloat(clean);
                                    return {
                                      ...item,
                                      scores: {
                                        ...item.scores,
                                        [col.key]: num != null && isFinite(num) ? num : null,
                                      },
                                    };
                                  }),
                                }));
                              }}
                              className="w-16 rounded-lg border border-transparent bg-transparent py-1 text-center font-mono text-sm font-bold tabular-nums outline-none focus:border-[#4f46e5] focus:bg-white dark:focus:bg-[#18152f]"
                            />
                          </td>
                        );
                      })}
                      <td className="border-r border-[#ecebf3] px-2 py-1.5 text-center font-mono font-extrabold tabular-nums dark:border-[#2b2750]">
                        {fmt1(rowSum)}
                      </td>
                      <td className="border-r border-[#ecebf3] px-2 py-1.5 text-center font-mono font-bold tabular-nums dark:border-[#2b2750]">
                        {maxTotal > 0 ? `${fmt1(pctVal)}%` : '—'}
                      </td>
                      <td
                        className={`border-r border-[#ecebf3] px-2 py-1.5 text-center font-mono font-extrabold tabular-nums dark:border-[#2b2750] ${
                          gr === 5 || gr === 4
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : gr === 2
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {gr ?? '—'}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onChange((p) => ({
                              ...p,
                              rows: p.rows.filter((x) => x.id !== row.id),
                            }))
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Add single student row */}
        <div className="mt-4 flex max-w-md gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddStudent();
              }
            }}
            placeholder={tr('Yangi o‘quvchi: familiya va ism', 'Новый ученик: фамилия и имя')}
            className="flex-1 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-sm font-medium outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
          />
          <button
            type="button"
            onClick={handleAddStudent}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3f2fb] px-4 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
          >
            <Plus className="h-4 w-4" />
            {tr('Qo‘shish', 'Добавить')}
          </button>
        </div>
      </div>
    </div>
  );
};
