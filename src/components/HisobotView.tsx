import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Percent,
  Plus,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { HisobotRow, HisobotState } from '../types';
import { parseHisobotJournal } from '../utils/emaktabParser';
import { exportHisobotPdf, renderHisobotPages } from '../utils/exporters';

interface HisobotViewProps {
  hisobot: HisobotState;
  schoolName: string;
  onChange: (updater: (prev: HisobotState) => HisobotState) => void;
  onToast: (msg: string) => void;
  onAskConfirm: (msg: string, action: () => void, danger?: boolean) => void;
}

const parsePercentCell = (v: string): number | null => {
  const n = parseFloat(String(v).replace(',', '.').replace('%', ''));
  return isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 10) / 10 : null;
};

const emptyRow = (cls = '', sub = ''): HisobotRow => ({
  cls,
  sub,
  bsb: [null, null, null, null],
  chsb: [null, null, null, null],
});

const keyOf = (cls: string, sub: string) =>
  `${String(cls).trim()}|${String(sub).trim()}`.toLowerCase();

export const HisobotView: React.FC<HisobotViewProps> = ({
  hisobot,
  schoolName,
  onChange,
  onToast,
  onAskConfirm,
}) => {
  const { tr } = useI18n();
  const [messages, setMessages] = useState<[boolean, string][]>([]);
  const [previewPages, setPreviewPages] = useState<string[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const has = hisobot.rows.some((r) => String(r.cls).trim() || String(r.sub).trim());
      if (!has) {
        setPreviewPages([]);
        return;
      }
      try {
        const canvases = renderHisobotPages(hisobot, schoolName, 1.05);
        setPreviewPages(canvases.map((c) => c.toDataURL('image/png')));
      } catch {
        setPreviewPages([]);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [hisobot, schoolName]);

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;

    const nextMsgs: [boolean, string][] = [];
    const parsedList: ReturnType<typeof parseHisobotJournal>[] = [];

    for (const f of arr) {
      try {
        const buf = await f.arrayBuffer();
        const J = parseHisobotJournal(buf);
        parsedList.push(J);
        nextMsgs.push([
          true,
          `${J.cls} · ${J.sub} · ${J.q}-${tr('chorak', 'четв.')}: ${[
            J.bsb != null ? `BSB ${J.bsb}%` : '',
            J.chsb != null ? `CHSB ${J.chsb}%` : '',
          ]
            .filter(Boolean)
            .join(', ')}`,
        ]);
      } catch (err) {
        nextMsgs.push([
          false,
          `${f.name}: ${
            err instanceof Error ? err.message : tr("o'qib bo'lmadi", 'не удалось прочитать')
          }`,
        ]);
      }
    }

    setMessages(nextMsgs);
    if (parsedList.length > 0) {
      onChange((prev) => {
        const next = structuredClone(prev);
        for (const J of parsedList) {
          let row = next.rows.find((x) => keyOf(x.cls, x.sub) === keyOf(J.cls, J.sub));
          if (!row) {
            row = emptyRow(J.cls, J.sub);
            next.rows.push(row);
          }
          if (J.bsb != null) row.bsb[J.q - 1] = J.bsb;
          if (J.chsb != null) row.chsb[J.q - 1] = J.chsb;
          if (!next.year && J.year) next.year = J.year;
          if (!next.teacher && J.teacher) next.teacher = J.teacher;
        }
        next.rows.sort(
          (a, b) =>
            (parseInt(a.cls, 10) || 0) - (parseInt(b.cls, 10) || 0) ||
            a.cls.localeCompare(b.cls) ||
            a.sub.localeCompare(b.sub)
        );
        return next;
      });
    }
  };

  const handleDownloadPdf = () => {
    try {
      exportHisobotPdf(hisobot, schoolName);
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
          {tr('BSB va CHSB yillik hisoboti', 'Годовой отчёт BSB и CHSB')}
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          {tr(
            'Yil davomidagi BSB va CHSB natijalari: har bir sinf va fan uchun diagrammalar hamda umumiy jadval — bitta PDF hujjatda.',
            'Годовые результаты BSB и CHSB: диаграммы по каждому классу и предмету, а также сводная таблица в одном PDF.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          {/* Upload card */}
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Jurnaldan olish', 'Загрузить из журнала')}
                </h3>
                <p className="text-xs text-[#8a87a6]">
                  {tr(
                    'eMaktab «Fan jurnali» fayli — bir nechtasini birdan tanlash mumkin',
                    'Файл журнала eMaktab — можно выбрать несколько сразу'
                  )}
                </p>
              </div>
            </div>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
              }}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#cfcdea] bg-[#f5f4fd]/40 p-4 transition-colors hover:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]/40"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                    {tr('Jurnal fayllarini tanlash', 'Выбрать файлы журналов')}
                  </div>
                  <div className="text-xs text-[#8a87a6]">
                    {tr(
                      '.xls yoki .xlsx — sinf, fan, chorak va foiz avtomatik hisoblanadi',
                      '.xls или .xlsx — класс, предмет, четверть и % считаются автоматически'
                    )}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#4f46e5] px-4 py-2 text-xs font-bold text-white">
                <Upload className="h-3.5 w-3.5" />
                {tr('Tanlash', 'Выбрать')}
              </span>
              <input
                type="file"
                accept=".xls,.xlsx"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {messages.length > 0 && (
              <div className="mt-3 space-y-2">
                {messages.map(([ok, text], i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 rounded-xl p-2.5 text-xs font-medium ${
                      ok
                        ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                    }`}
                  >
                    {ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-3 text-xs text-[#8a87a6]">
              {tr(
                '1-chorak jurnali BSB-1 va CHSB-1 ga, 2-chorak BSB-2 va CHSB-2 ga tushadi. Loyiha/laboratoriya ballari avtomatik ajratiladi.',
                'Журнал 1-й четверти попадает в BSB-1/CHSB-1, 2-й — в BSB-2/CHSB-2 и т. д.'
              )}
            </p>
          </div>

          {/* Metadata card */}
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

            <div className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Sarlavha (maktab nomi)', 'Заголовок (название школы)')}
                </label>
                <input
                  type="text"
                  maxLength={110}
                  value={hisobot.title}
                  onChange={(e) => onChange((p) => ({ ...p, title: e.target.value }))}
                  placeholder={schoolName || tr('5-umumiy o‘rta ta’lim maktabi', 'Школа №5')}
                  className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {tr('O‘quv yili', 'Учебный год')}
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={hisobot.year}
                    onChange={(e) => onChange((p) => ({ ...p, year: e.target.value }))}
                    placeholder="2025-2026"
                    className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {tr('Fan o‘qituvchisi (ixtiyoriy)', 'Учитель (необязательно)')}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={hisobot.teacher}
                    onChange={(e) => onChange((p) => ({ ...p, teacher: e.target.value }))}
                    placeholder={tr('Imzo qatori uchun', 'Для строки подписи')}
                    className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Results Table */}
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Percent className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Natijalar (foizda)', 'Результаты (в %)')}
                </h3>
                <p className="text-xs text-[#8a87a6]">
                  {tr(
                    'Istalgan katakni qo‘lda yozish yoki tuzatish mumkin (0–100)',
                    'Любую ячейку можно ввести или исправить вручную (0–100)'
                  )}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="text-[#5d5a78] dark:text-[#bbb8d6]">
                    <th className="pb-2 pr-1.5 text-left font-bold">{tr('Sinf', 'Класс')}</th>
                    <th className="pb-2 pr-1.5 text-left font-bold">{tr('Fan', 'Предмет')}</th>
                    {[1, 2, 3, 4].map((n) => (
                      <th key={`b${n}`} className="pb-2 pr-1 text-center font-bold">
                        BSB-{n}
                      </th>
                    ))}
                    {[1, 2, 3, 4].map((n) => (
                      <th key={`c${n}`} className="pb-2 pr-1 text-center font-bold">
                        CHSB-{n}
                      </th>
                    ))}
                    <th className="w-7 pb-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ecebf3] dark:divide-[#2b2750]">
                  {hisobot.rows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-6 text-center text-xs text-[#8a87a6]">
                        {tr(
                          'Hali ma’lumot yo‘q. Jurnal faylini yuklang yoki qator qo‘shing.',
                          'Данных пока нет. Загрузите журнал или добавьте строку.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    hisobot.rows.map((r, ri) => (
                      <tr key={ri}>
                        <td className="py-1.5 pr-1.5">
                          <input
                            type="text"
                            maxLength={15}
                            value={r.cls}
                            placeholder="5-A"
                            onChange={(e) => {
                              const v = e.target.value;
                              onChange((p) => {
                                const rows = p.rows.map((row, i) =>
                                  i === ri ? { ...row, cls: v } : row
                                );
                                return { ...p, rows };
                              });
                            }}
                            className="w-16 rounded-lg border border-[#ecebf3] bg-white px-2 py-1.5 font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                          />
                        </td>
                        <td className="py-1.5 pr-1.5">
                          <input
                            type="text"
                            maxLength={40}
                            value={r.sub}
                            placeholder={tr('Fan', 'Предмет')}
                            onChange={(e) => {
                              const v = e.target.value;
                              onChange((p) => {
                                const rows = p.rows.map((row, i) =>
                                  i === ri ? { ...row, sub: v } : row
                                );
                                return { ...p, rows };
                              });
                            }}
                            className="w-28 rounded-lg border border-[#ecebf3] bg-white px-2 py-1.5 font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                          />
                        </td>
                        {r.bsb.map((val, qi) => (
                          <td key={`b${qi}`} className="py-1.5 pr-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              maxLength={5}
                              defaultValue={val == null ? '' : String(val)}
                              onBlur={(e) => {
                                const parsed =
                                  e.target.value.trim() === ''
                                    ? null
                                    : parsePercentCell(e.target.value);
                                onChange((p) => {
                                  const rows = structuredClone(p.rows);
                                  rows[ri].bsb[qi] = parsed;
                                  return { ...p, rows };
                                });
                              }}
                              placeholder="—"
                              className="w-12 rounded-lg border border-[#ecebf3] bg-white px-1 py-1.5 text-center font-mono font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                            />
                          </td>
                        ))}
                        {r.chsb.map((val, qi) => (
                          <td key={`c${qi}`} className="py-1.5 pr-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              maxLength={5}
                              defaultValue={val == null ? '' : String(val)}
                              onBlur={(e) => {
                                const parsed =
                                  e.target.value.trim() === ''
                                    ? null
                                    : parsePercentCell(e.target.value);
                                onChange((p) => {
                                  const rows = structuredClone(p.rows);
                                  rows[ri].chsb[qi] = parsed;
                                  return { ...p, rows };
                                });
                              }}
                              placeholder="—"
                              className="w-12 rounded-lg border border-[#ecebf3] bg-white px-1 py-1.5 text-center font-mono font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                            />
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
                            title={tr("Qatorni o'chirish", 'Удалить строку')}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, rows: [...p.rows, emptyRow()] }))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3f2fb] px-3.5 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr('Qator qo‘shish', 'Добавить строку')}
              </button>
              {hisobot.rows.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onAskConfirm(
                      tr(
                        'Jadvaldagi barcha natijalar o‘chiriladi. Davom etilsinmi?',
                        'Все результаты в таблице будут удалены. Продолжить?'
                      ),
                      () => {
                        setMessages([]);
                        onChange((p) => ({ ...p, rows: [] }));
                      },
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {tr('Hammasini tozalash', 'Очистить всё')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Preview & Download */}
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
                    {tr('A4 · yotiq varaq', 'A4 · альбомный лист')}
                    {previewPages.length
                      ? ` · ${previewPages.length} ${tr('bet', 'стр.')}`
                      : ''}
                  </p>
                </div>
              </div>
            </div>

            <div className="max-h-[540px] space-y-3 overflow-y-auto rounded-xl border border-[#ecebf3] bg-[#f5f4fd] p-2.5 dark:border-[#2b2750] dark:bg-[#221e40]">
              {previewPages.length === 0 ? (
                <div className="px-4 py-16 text-center text-xs text-[#8a87a6]">
                  {tr(
                    'Jurnal faylini yuklang yoki jadvalga qator qo‘shing — hujjat ko‘rinishi shu yerda chiqadi.',
                    'Загрузите файл журнала или добавьте строку — здесь появится предпросмотр.'
                  )}
                </div>
              ) : (
                previewPages.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`${tr('Hisobot beti', 'Страница отчёта')} ${i + 1}`}
                    className="w-full rounded-lg bg-white shadow-sm"
                  />
                ))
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
