import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Contrast,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Languages,
  MapPin,
  Megaphone,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { DEFAULT_THRESHOLDS } from '../constants';
import { LANG_OPTIONS, useI18n } from '../i18n';
import type { ThemeMode, YandexAdConfig } from '../types';

export const AuthorCard: React.FC = () => {
  const { tr } = useI18n();
  return (
    <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
            <UserRound className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold tracking-wider text-[#4f46e5] uppercase dark:text-[#8079ff]">
              {tr('Muallif', 'Автор')}
            </div>
            <h3 className="text-lg font-extrabold text-[#16123a] dark:text-[#ecebff]">
              Vahhobov Doniyor
            </h3>
            <p className="text-sm font-medium leading-relaxed text-[#5d5a78] dark:text-[#bbb8d6]">
              {tr(
                'Toshkent tumani 14-sonli umumiy o‘rta ta’lim maktabi Informatika fani o‘qituvchisi Vahhobov Doniyor',
                'Учитель информатики средней общеобразовательной школы №14 Ташкентского района Ваххобов Дониёр'
              )}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold text-[#8a87a6] dark:text-[#9d9abb]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#4f46e5] dark:text-[#8079ff]" />
                {tr(
                  'Toshkent tumani 14-sonli umumiy o‘rta ta’lim maktabi',
                  'Ташкентский район, школа №14'
                )}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {tr('Informatika fani o‘qituvchisi', 'Учитель информатики')}
              </span>
            </div>
          </div>
        </div>

        <div className="shrink-0 space-y-1.5 sm:text-right">
          <div className="text-xs font-bold text-[#8a87a6] dark:text-[#9d9abb]">
            {tr('Bog‘lanish uchun Telegram:', 'Telegram для связи:')}
          </div>
          <a
            href="https://t.me/DOTERPRO"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0088cc] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#0077b5]"
          >
            <Send className="h-4 w-4" />
            <span>@DOTERPRO</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>
          <div className="text-[11px] font-mono font-medium text-[#8a87a6] dark:text-[#9d9abb]">
            https://t.me/DOTERPRO
          </div>
        </div>
      </div>
    </div>
  );
};

export const AuthorView: React.FC = () => {
  const { tr } = useI18n();
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          {tr('Muallif', 'Об авторе')}
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          {tr(
            'BSBMASTER platformasi muallifi va bog‘lanish ma’lumotlari.',
            'Информация об авторе платформы BSBMASTER и контакты для связи.'
          )}
        </p>
      </div>
      <AuthorCard />
    </div>
  );
};

interface SettingsViewProps {
  thresholds: [number, number, number];
  theme: ThemeMode;
  yanConfig: YandexAdConfig;
  onSaveThresholds: (next: [number, number, number]) => void;
  onThemeChange: (mode: ThemeMode) => void;
  onYanConfigChange: (next: YandexAdConfig) => void;
  onWipeData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  thresholds,
  theme,
  yanConfig,
  onSaveThresholds,
  onThemeChange,
  onYanConfigChange,
  onWipeData,
}) => {
  const { lang, setLang, tr } = useI18n();
  const [vals, setVals] = useState<[string, string, string]>([
    String(thresholds[0]),
    String(thresholds[1]),
    String(thresholds[2]),
  ]);
  const [error, setError] = useState('');
  const [yanDraft, setYanDraft] = useState<YandexAdConfig>(yanConfig);

  const handleSave = (reset = false) => {
    if (reset) {
      setVals([
        String(DEFAULT_THRESHOLDS[0]),
        String(DEFAULT_THRESHOLDS[1]),
        String(DEFAULT_THRESHOLDS[2]),
      ]);
      setError('');
      onSaveThresholds([...DEFAULT_THRESHOLDS]);
      return;
    }
    const parsed = vals.map((v) => parseFloat(v.replace(',', '.'))) as [number, number, number];
    if (
      !(
        parsed.every((x) => isFinite(x) && x > 0 && x <= 100) &&
        parsed[0] > parsed[1] &&
        parsed[1] > parsed[2]
      )
    ) {
      setError(
        tr(
          'Raqamlar 1 dan 100 gacha va kamayib borishi kerak: masalan 86, 66, 30',
          'Числа должны быть от 1 до 100 в порядке убывания: например 86, 66, 30'
        )
      );
      return;
    }
    setError('');
    onSaveThresholds(parsed);
  };

  const themeOptions: { key: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { key: 'light', label: tr('Kunduzgi', 'Светлая'), icon: <Sun className="h-4 w-4" /> },
    { key: 'dark', label: tr('Tungi', 'Тёмная'), icon: <Moon className="h-4 w-4" /> },
    { key: 'auto', label: tr('Avto', 'Авто'), icon: <Monitor className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          {tr('Sozlamalar', 'Настройки')}
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          {tr(
            'Til, baho chegaralari, ko‘rinish rejimi va Yandex reklama bloklarini boshqarish.',
            'Управление языком, порогами оценок, темой оформления и рекламными блоками Яндекса.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Grade Thresholds */}
        <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                {tr('Baho chegaralari (foizda)', 'Пороги оценок (в процентах)')}
              </h3>
              <p className="text-xs text-[#8a87a6]">
                {tr(
                  'Barcha hisobot va tahlillarda ishlatiladi',
                  'Используется во всех отчётах и аналитике'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              tr('«5» baho ≥', 'Оценка «5» ≥'),
              tr('«4» baho ≥', 'Оценка «4» ≥'),
              tr('«3» baho ≥', 'Оценка «3» ≥'),
            ].map((lbl, idx) => (
              <div key={lbl}>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {lbl}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={vals[idx]}
                    onChange={(e) => {
                      const next: [string, string, string] = [...vals];
                      next[idx] = e.target.value;
                      setVals(next);
                    }}
                    className="w-full rounded-xl border border-[#ecebf3] bg-white py-2.5 pl-3 pr-7 text-center font-mono text-sm font-bold tabular-nums outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#8a87a6]">
                    %
                  </span>
                </div>
              </div>
            ))}
          </div>

          {error && <p className="mt-3 text-xs font-bold text-rose-600">{error}</p>}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="rounded-xl bg-[#4f46e5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4338ca]"
            >
              {tr('Saqlash', 'Сохранить')}
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] px-3.5 py-2 text-xs font-bold text-[#5d5a78] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#bbb8d6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {tr('Asliga qaytarish (86 · 66 · 30)', 'Сбросить (86 · 66 · 30)')}
            </button>
          </div>
        </div>

        {/* Language & Theme Mode */}
        <div className="space-y-5 rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
          {/* Language Selector (Strictly ONLY Uzbek and Russian) */}
          <div>
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
                <Languages className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Sayt tili', 'Язык интерфейса')}
                </h3>
                <p className="text-xs text-[#8a87a6]">
                  {tr(
                    'Faqat o‘zbek va rus tillari mavjud',
                    'Доступны только узбекский и русский языки'
                  )}
                </p>
              </div>
            </div>
            <div className="inline-flex rounded-xl bg-[#f5f4fd] p-1 dark:bg-[#221e40]">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                    lang === opt.code
                      ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                      : 'text-[#5d5a78] dark:text-[#9d9abb]'
                  }`}
                >
                  <span className="font-mono text-[11px] font-extrabold text-[#4f46e5] dark:text-[#fde047]">
                    {opt.short}
                  </span>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme Mode */}
          <div className="border-t border-[#ecebf3] pt-4 dark:border-[#2b2750]">
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                <Contrast className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Ko‘rinish rejimi', 'Тема оформления')}
                </h3>
                <p className="text-xs text-[#8a87a6]">
                  {tr(
                    'Avto: kunduzi (07:00–19:00) yorug‘, kechasi qorong‘i',
                    'Авто: светлая днём (07:00–19:00), тёмная ночью'
                  )}
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-xl bg-[#f5f4fd] p-1 dark:bg-[#221e40]">
              {themeOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onThemeChange(opt.key)}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                    theme === opt.key
                      ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                      : 'text-[#5d5a78] dark:text-[#9d9abb]'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#ecebf3] pt-4 dark:border-[#2b2750]">
            <div className="flex items-start gap-2.5 text-xs text-[#5d5a78] dark:text-[#bbb8d6]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                {tr(
                  'Barcha sinflar va ballar faqat brauzeringizda saqlanadi. Begona kompyuterda ishlagan bo‘lsangiz, ma’lumotlarni tozalang.',
                  'Все классы и баллы хранятся только в вашем браузере. Если работали на чужом компьютере, очистите данные.'
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={onWipeData}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr('Barcha ma’lumotlarni o‘chirish', 'Удалить все данные')}
            </button>
          </div>
        </div>
      </div>

      {/* Yandex Advertising Network (RSYA) Slot Manager */}
      <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                {tr(
                  'Yandex Advertising Network (RSYA) reklama bloklari',
                  'Рекламная сеть Яндекса (РСЯ) — управление блоками'
                )}
              </h3>
              <p className="text-xs text-[#8a87a6]">
                {tr(
                  'context.js yuklangan. Yandex Partner kabinetidan olingan R-A-... ID larni kiriting yoki konteyner ID lari orqali ulang.',
                  'Загрузчик context.js подключён. Укажите ID блоков (R-A-...) из кабинета РСЯ или привяжите к готовым контейнерам.'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
              <input
                type="checkbox"
                checked={yanDraft.enabled}
                onChange={(e) => setYanDraft((p) => ({ ...p, enabled: e.target.checked }))}
                className="h-4 w-4 rounded accent-[#4f46e5]"
              />
              {tr('Reklama joylari faol', 'Рекламные блоки включены')}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
              <input
                type="checkbox"
                checked={yanDraft.showPlaceholders}
                onChange={(e) =>
                  setYanDraft((p) => ({ ...p, showPlaceholders: e.target.checked }))
                }
                className="h-4 w-4 rounded accent-[#4f46e5]"
              />
              {tr('Bo‘sh joylarni ko‘rsatish', 'Показывать пустые слоты')}
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
              {tr('Bosh sahifa banneri', 'Баннер на главной')}{' '}
              <span className="font-mono text-[11px] text-[#8a87a6]">(#yandex_rtb_home_banner)</span>
            </label>
            <input
              type="text"
              value={yanDraft.homeBannerId}
              onChange={(e) => setYanDraft((p) => ({ ...p, homeBannerId: e.target.value }))}
              placeholder="R-A-123456-1"
              className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 font-mono text-xs font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
              {tr('Pastki banner', 'Нижний баннер')}{' '}
              <span className="font-mono text-[11px] text-[#8a87a6]">(#yandex_rtb_content_bottom)</span>
            </label>
            <input
              type="text"
              value={yanDraft.contentBottomId}
              onChange={(e) => setYanDraft((p) => ({ ...p, contentBottomId: e.target.value }))}
              placeholder="R-A-123456-2"
              className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 font-mono text-xs font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
              {tr('Yon panel bloki', 'Блок в боковом меню')}{' '}
              <span className="font-mono text-[11px] text-[#8a87a6]">(#yandex_rtb_sidebar)</span>
            </label>
            <input
              type="text"
              value={yanDraft.sidebarId}
              onChange={(e) => setYanDraft((p) => ({ ...p, sidebarId: e.target.value }))}
              placeholder="R-A-123456-3"
              className="w-full rounded-xl border border-[#ecebf3] bg-white px-3 py-2 font-mono text-xs font-bold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#8a87a6]">
            {tr(
              'Har bir blok jadval va tugmalardan ajratilgan, «Reklama» yorlig‘i va aniq balandlik bilan joylashtirilgan.',
              'Каждый блок отделён от таблиц и кнопок, отмечен пометкой «Реклама» и имеет фиксированную минимальную высоту.'
            )}
          </p>
          <button
            type="button"
            onClick={() => onYanConfigChange(yanDraft)}
            className="rounded-xl bg-[#4f46e5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4338ca]"
          >
            {tr('Reklama sozlamasini saqlash', 'Сохранить настройки рекламы')}
          </button>
        </div>
      </div>

      {/* Author Section below Settings */}
      <AuthorCard />
    </div>
  );
};

export const HelpView: React.FC = () => {
  const { tr } = useI18n();
  const [openIdx, setOpenIdx] = useState<number>(0);

  const items = [
    {
      icon: <ClipboardCheck className="h-4 w-4 text-indigo-600" />,
      q: tr('BSB hisobotini qanday tayyorlayman?', 'Как подготовить отчёт СОР (BSB)?'),
      a: tr(
        '1) Ma’lumotlar qadamida maktab, sana, sinf, fan va BSB raqamini tanlang. 2) Savollar qadamida savollar soni (1–10) va maksimal ballarni kiriting. 3) O‘quvchilar qadamida eMaktab Excel faylini yuklang yoki ro‘yxatni yozing. 4) Ballar qadamida ballarni kiriting — barcha foiz va o‘rtacha ko‘rsatkichlar avtomatik hisoblanadi, Excel va PDF bir tugma bilan yuklanadi.',
        '1) На шаге «Данные» укажите школу, дату, класс, предмет и номер СОР. 2) На шаге «Вопросы» задайте количество заданий (1–10) и максимальные баллы. 3) На шаге «Ученики» загрузите Excel из eMaktab или введите список. 4) Введите баллы — все проценты и отчёт в Excel/PDF сформируются автоматически.'
      ),
    },
    {
      icon: <BarChart3 className="h-4 w-4 text-sky-600" />,
      q: tr('CHSB qanday to‘ldiriladi?', 'Как заполняется СОЧ (CHSB)?'),
      a: tr(
        'Savollar qadamida Bilish (B), Qo‘llash (Q) va Mulohaza (M) savollari soni, tartibi va har bir savol balini belgilang. Ballar qadamida to‘g‘ri javoblarni ✓ bilan belgilaysiz yoki aniq o‘nlik ball kiritasiz. Xulosa matni bo‘sh qoldirilsa, natijalarga qarab avtomatik yoziladi va A4 PDF tayyorlanadi.',
        'На шаге «Вопросы» задайте количество, порядок и баллы для Знания (B), Применения (Q) и Рассуждения (M). На шаге «Баллы» отмечайте верные ответы ✓ или вводите точные десятичные баллы. Вывод формируется автоматически, а отчёт выгружается в A4 PDF.'
      ),
    },
    {
      icon: <Activity className="h-4 w-4 text-amber-600" />,
      q: tr(
        'Diagnostika va «⬇ olish» tugmasi nima?',
        'Что такое Диагностика и кнопка «⬇ взять»?'
      ),
      a: tr(
        'BSB-1, BSB-2 va CHSB natijalari bitta jadval va 3D-uslubdagi diagrammada jamlanadi. Ustun ostidagi «⬇ olish» tugmasi joriy BSB yoki CHSB natijalarini shu ustunga avtomatik yuklaydi.',
        'Результаты BSB-1, BSB-2 и CHSB объединяются в одну таблицу и объёмную диаграмму. Кнопка «⬇ взять» под столбцом автоматически подтягивает текущие итоги BSB или CHSB.'
      ),
    },
    {
      icon: <FileSpreadsheet className="h-4 w-4 text-emerald-600" />,
      q: tr('eMaktab faylini qanday yuklayman?', 'Как загрузить файл из eMaktab?'),
      a: tr(
        'eMaktab tizimidan kerakli sinf va fanning jurnalini Excel (.xls yoki .xlsx) formatida yuklab oling. O‘quvchilar qadamida, Yillik hisobotda yoki Natijalar jadvalida shu faylni tanlasangiz — ro‘yxat va BSB/CHSB ballari o‘zi olinadi.',
        'Скачайте журнал нужного класса и предмета из eMaktab в формате Excel (.xls или .xlsx). При загрузке этого файла система сама извлечёт список учеников и баллы BSB/CHSB.'
      ),
    },
    {
      icon: <Smartphone className="h-4 w-4 text-indigo-600" />,
      q: tr('Telefonda qanday ishlayman?', 'Как работать со смартфона?'),
      a: tr(
        'Telefonda «Ballar» qadami avtomatik «Bittadan» rejimida ochiladi: har bir o‘quvchi alohida kartada, katta tezkor tugmalar bilan ko‘rinadi.',
        'На телефоне шаг «Баллы» автоматически открывается в карточном режиме «По одному»: каждый ученик отображается с крупными удобными кнопками.'
      ),
    },
    {
      icon: <Users className="h-4 w-4 text-emerald-600" />,
      q: tr('Bir nechta sinf bilan qanday ishlayman?', 'Как работать с несколькими классами?'),
      a: tr(
        '«Sinflarim» bo‘limida «Yangi sinf» tugmasini bosing. Har sinfning BSB, CHSB, Diagnostika ma’lumotlari va saqlangan ishlar tarixi alohida saqlanadi.',
        'Нажмите «Новый класс» в разделе «Мои классы». Для каждого класса отдельно сохраняются данные BSB, CHSB, Диагностики и история всех работ.'
      ),
    },
    {
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
      q: tr('Ro‘yxatdan o‘tish yoki token kerakmi?', 'Нужна ли регистрация или токены?'),
      a: tr(
        'Yo‘q! Ushbu kabinetda ro‘yxatdan o‘tish va tokenlar yo‘q. Barcha bo‘limlar (BSB, CHSB, Diagnostika, Sifat tahlili, Yillik hisobot, Natijalar jadvali) va PDF/Excel yuklab olishlar mutlaqo bepul va cheklovsiz.',
        'Нет! Регистрация и токены полностью убраны. Все разделы (BSB, CHSB, Диагностика, Анализ качества, Годовой отчёт, Таблица результатов) и выгрузка PDF/Excel доступны бесплатно и без ограничений.'
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          {tr('Qo‘llanma', 'Справка')}
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          {tr(
            'Platformadan foydalanish bo‘yicha qisqa va aniq yo‘riqnoma.',
            'Краткая и понятная инструкция по использованию платформы.'
          )}
        </p>
      </div>

      <div className="max-w-3xl space-y-2.5">
        {items.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className="overflow-hidden rounded-2xl border border-[#ecebf3] bg-white dark:border-[#2b2750] dark:bg-[#18152f]"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-bold text-[#16123a] dark:text-[#ecebff]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f5f4fd] dark:bg-[#221e40]">
                    {item.icon}
                  </div>
                  <span>{item.q}</span>
                </div>
                <Plus
                  className={`h-4 w-4 shrink-0 text-[#8a87a6] transition-transform duration-150 ${
                    isOpen ? 'rotate-45' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="border-t border-[#ecebf3] px-5 py-3.5 text-sm leading-relaxed text-[#5d5a78] dark:border-[#2b2750] dark:text-[#bbb8d6]">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
