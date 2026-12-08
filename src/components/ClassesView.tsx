import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  ClipboardCheck,
  GraduationCap,
  History,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { ClassesStore, ModeKey } from '../types';
import { getClassName, getModeStudentCount, sortClasses } from '../utils/calculations';

interface ClassesViewProps {
  store: ClassesStore;
  onNewClass: () => void;
  onDeleteClass: (id: string) => void;
  onOpenModeForClass: (id: string, mode: ModeKey) => void;
  onViewHistory: (id: string) => void;
}

export const ClassesView: React.FC<ClassesViewProps> = ({
  store,
  onNewClass,
  onDeleteClass,
  onOpenModeForClass,
  onViewHistory,
}) => {
  const { lang, tr, tSubject, tQuarter } = useI18n();
  const [query, setQuery] = useState('');
  const sorted = sortClasses(store).filter((rec) =>
    getClassName(rec.data, lang).toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
            {tr('Mening sinflarim', 'Мои классы')}
          </h2>
          <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
            {tr(
              'Har bir sinf o‘z ro‘yxati, BSB, CHSB, Diagnostika va saqlangan ishlar tarixiga ega.',
              'У каждого класса свой список учеников, отчёты BSB, CHSB, Диагностика и история работ.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onNewClass}
          className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#4338ca]"
        >
          <Plus className="h-4 w-4" />
          {tr('Yangi sinf', 'Новый класс')}
        </button>
      </div>

      {store.list.length > 4 && (
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a87a6]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Sinfni qidirish: masalan 7-B', 'Поиск класса: например 7-B')}
            className="w-full rounded-xl border border-[#ecebf3] bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((rec) => {
          const isOpen = rec.id === store.act;
          const m = rec.data.modes.bsb;
          const histCount = (rec.data.history || []).length;
          const meta =
            [
              m.sub ? tSubject(m.sub) : '',
              m.q ? tQuarter(m.q) : '',
              histCount ? tr(`Tarix: ${histCount} ta`, `История: ${histCount}`) : '',
            ]
              .filter(Boolean)
              .join(' · ') || tr('Fan tanlanmagan', 'Предмет не выбран');

          return (
            <div
              key={rec.id}
              className={`rounded-2xl border bg-white p-5 transition-all dark:bg-[#18152f] ${
                isOpen
                  ? 'border-[#4f46e5] ring-2 ring-[#4f46e5]/15 dark:border-[#8079ff]'
                  : 'border-[#ecebf3] dark:border-[#2b2750]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {getClassName(rec.data, lang)}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[#8a87a6] dark:text-[#9d9abb]">
                    {meta}
                    {isOpen ? tr(' · Joriy sinf', ' · Текущий класс') : ''}
                  </p>
                </div>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isOpen
                      ? 'bg-[#4f46e5] text-white'
                      : 'bg-[#f5f4fd] text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                </div>
              </div>

              <div className="my-4 grid grid-cols-4 gap-2 rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                <div>
                  <div className="tabular-nums text-base font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {getModeStudentCount(rec.data, 'bsb')}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">BSB</div>
                </div>
                <div>
                  <div className="tabular-nums text-base font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {getModeStudentCount(rec.data, 'chsb')}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">CHSB</div>
                </div>
                <div>
                  <div className="tabular-nums text-base font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {getModeStudentCount(rec.data, 'dg')}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('Diag.', 'Диаг.')}
                  </div>
                </div>
                <div>
                  <div className="tabular-nums text-base font-extrabold text-[#4f46e5] dark:text-[#8079ff]">
                    {histCount}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('Tarix', 'История')}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenModeForClass(rec.id, 'bsb')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4f46e5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4338ca]"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  BSB
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModeForClass(rec.id, 'chsb')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#f3f2fb] px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  CHSB
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModeForClass(rec.id, 'dg')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#ecebf3] px-3 py-1.5 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#ecebff] dark:hover:bg-[#221e40]"
                >
                  <Activity className="h-3.5 w-3.5" />
                  {tr('Diagnostika', 'Диагностика')}
                </button>
                <button
                  type="button"
                  onClick={() => onViewHistory(rec.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#ecebf3] px-3 py-1.5 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#ecebff] dark:hover:bg-[#221e40]"
                >
                  <History className="h-3.5 w-3.5 text-[#4f46e5] dark:text-[#8079ff]" />
                  {tr(`Tarix (${histCount})`, `История (${histCount})`)}
                </button>
                {!isOpen && (
                  <button
                    type="button"
                    onClick={() => onDeleteClass(rec.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#ecebf3] px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-[#2b2750] dark:text-rose-400 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewClass}
          className="flex min-h-[210px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#cfcdea] p-6 text-center transition-colors hover:border-[#4f46e5] hover:bg-indigo-50/40 dark:border-[#2b2750] dark:hover:border-[#8079ff] dark:hover:bg-[#221e40]/40"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
            <Plus className="h-6 w-6" />
          </div>
          <div className="text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
            {tr('Yangi sinf yaratish', 'Создать новый класс')}
          </div>
          <p className="max-w-[230px] text-xs font-medium text-[#8a87a6] dark:text-[#9d9abb]">
            {tr(
              'Sinf raqami, harfi va o‘quvchilar ro‘yxatini Excel’dan yuklang yoki qo‘lda kiriting',
              'Укажите номер, букву класса и загрузите список учеников из Excel или вручную'
            )}
          </p>
        </button>
      </div>
    </div>
  );
};
