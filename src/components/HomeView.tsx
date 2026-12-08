import React from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Percent,
  ShieldCheck,
  Table2,
  Trash2,
  Users,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { ClassesStore, ViewKey, YandexAdConfig } from '../types';
import {
  getAveragePercent,
  getClassName,
  getModeStudentCount,
  sortClasses,
} from '../utils/calculations';
import { YandexAdSlot } from './YandexAdSlot';

interface HomeViewProps {
  store: ClassesStore;
  yanConfig: YandexAdConfig;
  isDark: boolean;
  onNavigate: (view: ViewKey) => void;
  onSwitchClass: (id: string) => void;
  onNewClass: () => void;
  onWipeData: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  store,
  yanConfig,
  isDark,
  onNavigate,
  onSwitchClass,
  onNewClass,
  onWipeData,
}) => {
  const { lang, tr } = useI18n();
  const activeRecord = store.list.find((x) => x.id === store.act) || store.list[0];
  const activeData = activeRecord.data;
  const currentClassName = getClassName(activeData, lang);
  const bsbAvg = getAveragePercent(activeData, 'bsb');
  const chsbAvg = getAveragePercent(activeData, 'chsb');
  const sorted = sortClasses(store);

  const quickActions: {
    view: ViewKey;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accentBg: string;
    accentText: string;
  }[] = [
    {
      view: 'bsb',
      title: tr('BSB hisoboti', 'Отчёт СОР (BSB)'),
      subtitle: tr("Bo'lim bo'yicha nazorat", 'Оценивание за раздел'),
      icon: <ClipboardCheck className="h-5 w-5" />,
      accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
      accentText: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      view: 'chsb',
      title: tr('CHSB hisoboti', 'Отчёт СОЧ (CHSB)'),
      subtitle: tr('Choraklik nazorat tahlili', 'Анализ за четверть'),
      icon: <BarChart3 className="h-5 w-5" />,
      accentBg: 'bg-sky-50 dark:bg-sky-950/60',
      accentText: 'text-sky-600 dark:text-sky-400',
    },
    {
      view: 'dg',
      title: tr('Diagnostika', 'Диагностика'),
      subtitle: tr('BSB va CHSB bitta jadvalda', 'BSB и CHSB в одной таблице'),
      icon: <Activity className="h-5 w-5" />,
      accentBg: 'bg-amber-50 dark:bg-amber-950/60',
      accentText: 'text-amber-600 dark:text-amber-400',
    },
    {
      view: 'sf',
      title: tr('Sifat tahlili', 'Анализ качества'),
      subtitle: tr('Sinflar kesimida A4 hisobot', 'Отчёт A4 по классам'),
      icon: <Percent className="h-5 w-5" />,
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
      accentText: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      view: 'hb',
      title: tr('Yillik hisobot', 'Годовой отчёт'),
      subtitle: tr('4 chorak BSB/CHSB diagramma', 'Диаграмма BSB/CHSB за 4 четверти'),
      icon: <CalendarRange className="h-5 w-5" />,
      accentBg: 'bg-violet-50 dark:bg-violet-950/60',
      accentText: 'text-violet-600 dark:text-violet-400',
    },
    {
      view: 'nj',
      title: tr('Natijalar jadvali', 'Таблица результатов'),
      subtitle: tr('eMaktab jurnalidan tahlil', 'Анализ из журнала eMaktab'),
      icon: <Table2 className="h-5 w-5" />,
      accentBg: 'bg-rose-50 dark:bg-rose-950/60',
      accentText: 'text-rose-600 dark:text-rose-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff] sm:text-3xl">
            {tr('Xush kelibsiz', 'Добро пожаловать')}
          </h2>
          <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
            {activeData.school ? `${activeData.school} · ` : ''}
            {tr(
              'Ro‘yxatdan o‘tish va cheklovlarsiz — barcha xizmatlar darhol tayyor.',
              'Без регистрации и ограничений — все инструменты готовы к работе.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('help')}
          className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-4 py-2 text-sm font-semibold text-[#16123a] transition-colors hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff] dark:hover:bg-[#221e40]"
        >
          <BookOpen className="h-4 w-4 text-[#4f46e5] dark:text-[#8079ff]" />
          {tr('Qo‘llanma', 'Справка')}
        </button>
      </div>

      {/* Quick Actions Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {quickActions.map((qa) => (
          <button
            key={qa.view}
            type="button"
            onClick={() => onNavigate(qa.view)}
            className="group flex items-center gap-3.5 rounded-2xl border border-[#ecebf3] bg-white p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#4f46e5]/40 hover:shadow-md dark:border-[#2b2750] dark:bg-[#18152f] dark:hover:border-[#8079ff]/50"
          >
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${qa.accentBg} ${qa.accentText}`}
            >
              {qa.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-bold text-[#16123a] dark:text-[#ecebff]">
                {qa.title}
              </div>
              <div className="truncate text-xs font-medium text-[#8a87a6] dark:text-[#9d9abb]">
                {qa.subtitle}
              </div>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f5f4fd] text-[#4f46e5] transition-colors group-hover:bg-[#4f46e5] group-hover:text-white dark:bg-[#221e40] dark:text-[#8079ff] dark:group-hover:bg-[#4f46e5] dark:group-hover:text-white">
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>
        ))}
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
              {currentClassName.replace(/ (sinf|класс)$/i, '')}
            </div>
            <div className="text-xs font-semibold text-[#8a87a6] dark:text-[#9d9abb]">
              {tr('Joriy sinf', 'Текущий класс')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="tabular-nums text-xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
              {store.list.length}
            </div>
            <div className="text-xs font-semibold text-[#8a87a6] dark:text-[#9d9abb]">
              {tr('Saqlangan sinf', 'Сохранённых классов')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <Percent className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="tabular-nums text-xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
              {bsbAvg == null ? '—' : `${bsbAvg}%`}
            </div>
            <div className="text-xs font-semibold text-[#8a87a6] dark:text-[#9d9abb]">
              {tr('BSB o‘rtacha foiz', 'Средний % СОР (BSB)')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-[#ecebf3] bg-white p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
            <Percent className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="tabular-nums text-xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
              {chsbAvg == null ? '—' : `${chsbAvg}%`}
            </div>
            <div className="text-xs font-semibold text-[#8a87a6] dark:text-[#9d9abb]">
              {tr('CHSB o‘rtacha foiz', 'Средний % СОЧ (CHSB)')}
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Yandex Advertising Network Banner Zone */}
      <YandexAdSlot
        slotId="yandex_rtb_home_banner"
        blockId={yanConfig.homeBannerId}
        enabled={yanConfig.enabled}
        showPlaceholder={yanConfig.showPlaceholders}
        variant="banner"
        isDark={isDark}
        onConfigure={() => onNavigate('set')}
      />

      {/* Classes & Privacy Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f] lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Mening sinflarim', 'Мои классы')}
                </h3>
                <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                  {tr('Shu brauzerda saqlangan sinflar', 'Классы, сохранённые в браузере')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onNewClass}
                className="inline-flex items-center gap-1 rounded-xl bg-[#4f46e5] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#4338ca]"
              >
                + {tr('Yangi sinf', 'Новый класс')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cls')}
                className="inline-flex items-center gap-1 rounded-xl bg-[#f3f2fb] px-3 py-1.5 text-xs font-bold text-[#4f46e5] transition-colors hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff] dark:hover:bg-[#2b2750]"
              >
                {tr('Barchasi', 'Все')}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#ecebf3] dark:divide-[#2b2750]">
            {sorted.slice(0, 5).map((rec) => {
              const isOpen = rec.id === store.act;
              return (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                        isOpen
                          ? 'bg-indigo-600 text-white'
                          : 'bg-[#f5f4fd] text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]'
                      }`}
                    >
                      <GraduationCap className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                        <span>{getClassName(rec.data, lang)}</span>
                        {isOpen && (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            · {tr('Joriy ochiq', 'Текущий')}
                          </span>
                        )}
                      </div>
                      <div className="tabular-nums text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                        BSB {getModeStudentCount(rec.data, 'bsb')} · CHSB{' '}
                        {getModeStudentCount(rec.data, 'chsb')} {tr('o‘quvchi', 'уч.')}
                        {(rec.data.history || []).length > 0
                          ? tr(
                              ` · Tarix: ${(rec.data.history || []).length} ta`,
                              ` · История: ${(rec.data.history || []).length}`
                            )
                          : ''}
                      </div>
                    </div>
                  </div>
                  {!isOpen && (
                    <button
                      type="button"
                      onClick={() => onSwitchClass(rec.id)}
                      className="rounded-lg border border-[#ecebf3] px-3 py-1.5 text-xs font-bold text-[#16123a] transition-colors hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#ecebff] dark:hover:bg-[#221e40]"
                    >
                      {tr('Ochish', 'Открыть')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {store.list.length > 5 && (
            <button
              type="button"
              onClick={() => onNavigate('cls')}
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#f5f4fd] py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
            >
              {tr(
                `Yana ${store.list.length - 5} ta sinf — barchasini ko‘rish`,
                `Ещё ${store.list.length - 5} кл. — показать все`
              )}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white p-5 dark:border-emerald-900/50 dark:from-emerald-950/30 dark:to-[#18152f] lg:col-span-5">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                {tr('Ma’lumotlaringiz xavfsiz', 'Ваши данные под защитой')}
              </h3>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {tr('Shu kompyuterda saqlanadi', 'Хранятся только на этом устройстве')}
              </p>
            </div>
          </div>

          <ul className="mb-5 space-y-2.5 text-sm text-[#16123a] dark:text-[#ecebff]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'ru' ? (
                  <>
                    Имена и баллы учеников <b>хранятся только в этом браузере</b>.
                  </>
                ) : (
                  <>
                    O‘quvchilar <b>ismlari va ballari faqat shu brauzerda</b> saqlanadi.
                  </>
                )}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {tr(
                  'Hech qanday serverga yuborilmaydi va ro‘yxatdan o‘tish talab qilinmaydi.',
                  'Ничего не отправляется на сторонние серверы, регистрация не требуется.'
                )}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {tr(
                  'Barcha Excel va PDF hisobotlar cheklovsiz hamda bepul yuklab olinadi.',
                  'Все отчёты Excel и PDF скачиваются бесплатно и без ограничений.'
                )}
              </span>
            </li>
          </ul>

          <button
            type="button"
            onClick={onWipeData}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/50 dark:bg-[#221e40] dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {tr('Ma’lumotlarni bu kompyuterdan o‘chirish', 'Удалить данные с этого устройства')}
          </button>
        </div>
      </div>
    </div>
  );
};
