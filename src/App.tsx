import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Monitor,
  Moon,
  Percent,
  Settings,
  Sun,
  Table2,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  createDefaultClassesStore,
  createDefaultHisobotState,
  createDefaultNatijalarState,
  createDefaultSifatState,
  createEmptyClassData,
} from './constants';
import {
  createI18nValue,
  DEFAULT_YAN_CONFIG,
  LANG_OPTIONS,
  LangContext,
} from './i18n';
import type {
  ClassData,
  ClassHistoryEntry,
  ClassesStore,
  HisobotState,
  Lang,
  ModeKey,
  NatijalarState,
  SifatState,
  ThemeMode,
  ViewKey,
  YandexAdConfig,
} from './types';
import { getClassName, upsertHistoryEntry } from './utils/calculations';
import { HomeView } from './components/HomeView';
import { ClassesView } from './components/ClassesView';
import { WorkView } from './components/WorkView';
import { SifatView } from './components/SifatView';
import { HisobotView } from './components/HisobotView';
import { NatijalarView } from './components/NatijalarView';
import { AuthorView, HelpView, SettingsView } from './components/SettingsHelpView';
import { ConfirmModal } from './components/ConfirmModal';
import { NewClassModal, type NewClassPayload } from './components/NewClassModal';
import { ClassHistoryModal } from './components/ClassHistoryModal';
import { YandexAdSlot } from './components/YandexAdSlot';

const STORAGE_KEYS = {
  CLASSES: 'smartbsb_classes_v2',
  SIFAT: 'smartbsb_sifat_v2',
  HISOBOT: 'smartbsb_hisobot_v2',
  NATIJALAR: 'smartbsb_natijalar_v2',
  UI: 'smartbsb_ui_v2',
  THEME: 'smartbsb_theme',
  LANG: 'smartbsb_lang',
  YAN: 'smartbsb_yan_v1',
};

const TITLES: Record<ViewKey, { uz: [string, string]; ru: [string, string] }> = {
  home: {
    uz: ['Bosh sahifa', 'Kabinet'],
    ru: ['Главная', 'Кабинет учителя'],
  },
  cls: {
    uz: ['Sinflarim', 'Shu brauzerda saqlangan sinflar'],
    ru: ['Мои классы', 'Классы, сохранённые в этом браузере'],
  },
  bsb: {
    uz: ['BSB hisoboti', 'Bo‘lim bo‘yicha summativ baholash'],
    ru: ['Отчёт СОР (BSB)', 'Суммативное оценивание за раздел'],
  },
  chsb: {
    uz: ['CHSB hisoboti', 'Choraklik summativ baholash'],
    ru: ['Отчёт СОЧ (CHSB)', 'Суммативное оценивание за четверть'],
  },
  dg: {
    uz: ['Diagnostika', 'BSB va CHSB natijalari bitta jadvalda'],
    ru: ['Диагностика', 'Результаты BSB и CHSB в одной таблице'],
  },
  sf: {
    uz: ['Sifat tahlili', 'Sinflar kesimida A4 tahliliy hujjat'],
    ru: ['Анализ качества', 'Аналитический отчёт A4 по классам'],
  },
  hb: {
    uz: ['Yillik hisobot', 'BSB va CHSB yillik diagramma va jadval'],
    ru: ['Годовой отчёт', 'Годовая диаграмма и таблица BSB и CHSB'],
  },
  nj: {
    uz: ['Natijalar jadvali', 'eMaktab jurnalidan baholar tahlili'],
    ru: ['Таблица результатов', 'Анализ оценок из журнала eMaktab'],
  },
  help: {
    uz: ['Qo‘llanma', 'Foydalanish bo‘yicha yo‘riqnoma'],
    ru: ['Справка', 'Краткое руководство по работе'],
  },
  set: {
    uz: ['Sozlamalar', 'Til, baho chegaralari, ko‘rinish va reklama'],
    ru: ['Настройки', 'Язык, пороги оценок, тема и реклама'],
  },
  author: {
    uz: ['Muallif', 'Loyiha muallifi haqida ma’lumot'],
    ru: ['Об авторе', 'Информация об авторе проекта'],
  },
};

function loadJson<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

export default function App() {
  const [store, setStore] = useState<ClassesStore>(() =>
    loadJson(STORAGE_KEYS.CLASSES, createDefaultClassesStore)
  );
  const [sifat, setSifat] = useState<SifatState>(() =>
    loadJson(STORAGE_KEYS.SIFAT, () => createDefaultSifatState())
  );
  const [hisobot, setHisobot] = useState<HisobotState>(() =>
    loadJson(STORAGE_KEYS.HISOBOT, () => createDefaultHisobotState())
  );
  const [natijalar, setNatijalar] = useState<NatijalarState>(() =>
    loadJson(STORAGE_KEYS.NATIJALAR, () => createDefaultNatijalarState())
  );

  const [view, setView] = useState<ViewKey>(() => {
    const saved = loadJson<{ view?: ViewKey }>(STORAGE_KEYS.UI, () => ({}));
    return saved.view && TITLES[saved.view] ? saved.view : 'home';
  });
  const [steps, setSteps] = useState<Record<'bsb' | 'chsb', number>>(() => {
    const saved = loadJson<{ steps?: Record<'bsb' | 'chsb', number> }>(
      STORAGE_KEYS.UI,
      () => ({})
    );
    return saved.steps || { bsb: 1, chsb: 1 };
  });
  const [oneMode, setOneMode] = useState<boolean | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const t = localStorage.getItem(STORAGE_KEYS.THEME);
      return t === 'light' || t === 'dark' || t === 'auto' ? t : 'light';
    } catch {
      return 'light';
    }
  });
  const [isDarkResolved, setIsDarkResolved] = useState(false);

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const l = localStorage.getItem(STORAGE_KEYS.LANG);
      return l === 'ru' || l === 'uz' ? l : 'uz';
    } catch {
      return 'uz';
    }
  });

  const [yanConfig, setYanConfig] = useState<YandexAdConfig>(() => ({
    ...DEFAULT_YAN_CONFIG,
    ...loadJson<Partial<YandexAdConfig>>(STORAGE_KEYS.YAN, () => ({})),
  }));

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newClassOpen, setNewClassOpen] = useState(false);
  const [historyClassId, setHistoryClassId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    message: string;
    danger: boolean;
    onConfirm: () => void;
  }>({ open: false, message: '', danger: false, onConfirm: () => {} });

  const i18n = useMemo(() => createI18nValue(lang, setLang), [lang]);
  const { tr } = i18n;

  // Persist states
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CLASSES, JSON.stringify(store));
    } catch {}
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SIFAT, JSON.stringify(sifat));
    } catch {}
  }, [sifat]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.HISOBOT, JSON.stringify(hisobot));
    } catch {}
  }, [hisobot]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NATIJALAR, JSON.stringify(natijalar));
    } catch {}
  }, [natijalar]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.UI, JSON.stringify({ view, steps }));
    } catch {}
  }, [view, steps]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.YAN, JSON.stringify(yanConfig));
    } catch {}
  }, [yanConfig]);

  // Apply language to HTML & document title
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LANG, lang);
    } catch {}
    document.documentElement.lang = lang;
    document.title =
      lang === 'ru'
        ? 'BSBMASTER — Система СОР (BSB), СОЧ (CHSB) и Диагностики'
        : 'BSBMASTER — BSB, CHSB va Diagnostika tizimi';
  }, [lang]);

  // Apply theme
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {}
    const updateDarkClass = () => {
      const h = new Date().getHours();
      const dark =
        theme === 'dark' ||
        (theme === 'auto' &&
          (window.matchMedia('(prefers-color-scheme: dark)').matches || h >= 19 || h < 7));
      document.documentElement.classList.toggle('dark', dark);
      setIsDarkResolved(dark);
    };
    updateDarkClass();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', updateDarkClass);
    return () => mq.removeEventListener('change', updateDarkClass);
  }, [theme]);

  const showToast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, undo ? 5500 : 3200);
  }, []);

  const askConfirm = useCallback(
    (message: string, onConfirm: () => void, danger = false) => {
      setConfirmState({
        open: true,
        message,
        danger,
        onConfirm: () => {
          setConfirmState((s) => ({ ...s, open: false }));
          onConfirm();
        },
      });
    },
    []
  );

  const activeRecord = useMemo(
    () => store.list.find((r) => r.id === store.act) || store.list[0],
    [store]
  );
  const activeData = activeRecord.data;
  const currentClassName = getClassName(activeData, lang);

  const updateActiveData = useCallback(
    (updater: (prev: ClassData) => ClassData) => {
      setStore((prev) => ({
        ...prev,
        list: prev.list.map((rec) =>
          rec.id === prev.act ? { ...rec, data: updater(rec.data) } : rec
        ),
      }));
    },
    []
  );

  const handleNavigate = useCallback((nextView: ViewKey) => {
    setView(nextView);
    setDrawerOpen(false);
    if (nextView === 'bsb' || nextView === 'chsb' || nextView === 'dg') {
      setStore((prev) => ({
        ...prev,
        list: prev.list.map((rec) =>
          rec.id === prev.act ? { ...rec, data: { ...rec.data, mode: nextView } } : rec
        ),
      }));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleOpenNewClassModal = useCallback(() => {
    setNewClassOpen(true);
  }, []);

  const handleCreateClassFromModal = useCallback(
    (payload: NewClassPayload) => {
      const newId = 'cls-' + Date.now().toString(36);
      setStore((prev) => {
        const cur = prev.list.find((x) => x.id === prev.act)?.data;
        const fresh = createEmptyClassData(
          cur?.school || '',
          cur?.sig || ['', '', ''],
          cur?.th || [86, 66, 30]
        );
        fresh.modes.bsb.cls = payload.clsName;
        fresh.modes.chsb.cls = payload.clsName;
        fresh.modes.dg.cls = payload.clsName;

        let uid = fresh.uid;
        fresh.lists.bsb = payload.students.map((name) => ({ id: uid++, name, sc: {} }));
        fresh.lists.chsb = payload.students.map((name) => ({ id: uid++, name, sc: {} }));
        fresh.lists.dg = payload.students.map((name) => ({ id: uid++, name, sc: {} }));

        if (payload.diagInfo && payload.diagInfo.cols.length > 0) {
          fresh.modes.dg.cols = payload.diagInfo.cols.slice(0, 6).map((col) => {
            const v: Record<number, number> = {};
            fresh.lists.dg.forEach((st) => {
              const found = col.by[st.name.toLowerCase()];
              if (found != null) v[st.id] = found;
            });
            return { name: col.name, date: col.date, max: col.max, v };
          });
          if (payload.diagInfo.sub) {
            fresh.modes.dg.sub = payload.diagInfo.sub;
            fresh.modes.bsb.sub = payload.diagInfo.sub;
            fresh.modes.chsb.sub = payload.diagInfo.sub;
          }
          if (payload.diagInfo.q) {
            fresh.modes.dg.q = payload.diagInfo.q;
          }
          if (payload.diagInfo.teacher && !fresh.sig[2]) {
            fresh.sig[2] = payload.diagInfo.teacher;
          }
        }
        fresh.uid = uid;
        return {
          act: newId,
          list: [...prev.list, { id: newId, data: fresh }],
        };
      });
      setNewClassOpen(false);
      showToast(
        lang === 'ru'
          ? `${payload.clsName} создан${
              payload.students.length ? ` (${payload.students.length} уч.)` : ''
            }`
          : `${payload.clsName} yaratildi${
              payload.students.length ? ` (${payload.students.length} ta o‘quvchi)` : ''
            }`
      );
    },
    [showToast, lang]
  );

  const handleSwitchClass = useCallback(
    (id: string) => {
      const found = store.list.find((x) => x.id === id);
      if (!found) return;
      setStore((prev) => ({ ...prev, act: id }));
      showToast(
        lang === 'ru'
          ? `Выбран ${getClassName(found.data, lang)}`
          : `${getClassName(found.data, lang)} tanlandi`
      );
    },
    [store.list, showToast, lang]
  );

  const handleOpenModeForClass = useCallback(
    (id: string, targetMode: ModeKey) => {
      const found = store.list.find((x) => x.id === id);
      if (!found) return;
      setStore((prev) => ({
        ...prev,
        act: id,
        list: prev.list.map((rec) =>
          rec.id === id ? { ...rec, data: { ...rec.data, mode: targetMode } } : rec
        ),
      }));
      setView(targetMode);
      if (targetMode === 'bsb' || targetMode === 'chsb') {
        setSteps((prev) => ({ ...prev, [targetMode]: 1 }));
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      showToast(
        lang === 'ru'
          ? `${getClassName(found.data, lang)} · Открыт ${targetMode.toUpperCase()}`
          : `${getClassName(found.data, lang)} · ${targetMode.toUpperCase()} ochildi`
      );
    },
    [store.list, showToast, lang]
  );

  const handleSaveToHistory = useCallback(
    (targetMode: 'bsb' | 'chsb', silent = false) => {
      const students = activeData.lists[targetMode];
      if (!students.length) {
        if (!silent) {
          showToast(
            tr(
              "Avval o‘quvchilar ro‘yxatini qo‘shing",
              'Сначала добавьте список учеников'
            )
          );
        }
        return;
      }
      let titleMsg = '';
      let wasUpdated = false;
      updateActiveData((prev) => {
        const res = upsertHistoryEntry(prev, targetMode);
        titleMsg = res.entry.title;
        wasUpdated = res.updated;
        return res.next;
      });
      if (!silent) {
        showToast(
          wasUpdated
            ? tr(
                `${titleMsg} sinf tarixida yangilandi`,
                `${titleMsg} обновлён в истории класса`
              )
            : tr(
                `${titleMsg} sinf tarixiga saqlandi`,
                `${titleMsg} сохранён в историю класса`
              )
        );
      }
    },
    [activeData.lists, updateActiveData, showToast, tr]
  );

  const handleOpenHistoryEntry = useCallback(
    (classId: string, entry: ClassHistoryEntry) => {
      setStore((prev) => ({
        ...prev,
        act: classId,
        list: prev.list.map((rec) => {
          if (rec.id !== classId) return rec;
          const next = structuredClone(rec.data);
          next.mode = entry.mode;
          if (entry.mode === 'bsb') {
            next.modes.bsb = structuredClone(entry.config) as ClassData['modes']['bsb'];
            next.lists.bsb = structuredClone(entry.students);
          } else {
            next.modes.chsb = structuredClone(entry.config) as ClassData['modes']['chsb'];
            next.lists.chsb = structuredClone(entry.students);
          }
          return { ...rec, data: next };
        }),
      }));
      setView(entry.mode);
      setSteps((prev) => ({ ...prev, [entry.mode]: 4 }));
      setHistoryClassId(null);
      window.scrollTo({ top: 0, behavior: 'instant' });
      showToast(
        tr(`Tarixdan ochildi: ${entry.title}`, `Открыто из истории: ${entry.title}`)
      );
    },
    [showToast, tr]
  );

  const handleDeleteHistoryEntry = useCallback(
    (classId: string, entryId: string) => {
      askConfirm(
        tr(
          'Ushbu yozuv sinf tarixidan o‘chirilsinmi?',
          'Удалить эту запись из истории класса?'
        ),
        () => {
          setStore((prev) => ({
            ...prev,
            list: prev.list.map((rec) =>
              rec.id === classId
                ? {
                    ...rec,
                    data: {
                      ...rec.data,
                      history: (rec.data.history || []).filter((h) => h.id !== entryId),
                    },
                  }
                : rec
            ),
          }));
          showToast(tr('Yozuv tarixdan o‘chirildi', 'Запись удалена из истории'));
        },
        true
      );
    },
    [askConfirm, showToast, tr]
  );

  const handleDeleteClass = useCallback(
    (id: string) => {
      const target = store.list.find((x) => x.id === id);
      if (!target || id === store.act) return;
      const nm = getClassName(target.data, lang);
      askConfirm(
        tr(
          `«${nm}» sinfi va undagi barcha ballar o‘chirilsinmi?`,
          `Удалить класс «${nm}» и все его баллы?`
        ),
        () => {
          setStore((prev) => ({
            ...prev,
            list: prev.list.filter((x) => x.id !== id),
          }));
          showToast(tr('Sinf o‘chirildi', 'Класс удалён'));
        },
        true
      );
    },
    [store.list, store.act, askConfirm, showToast, lang, tr]
  );

  const handleWipeAllData = useCallback(() => {
    askConfirm(
      tr(
        'Bu brauzerdagi barcha ma’lumotlaringiz (sinflar, o‘quvchilar, ballar, maktab va imzolar) o‘chirilsinmi? Buni qaytarib bo‘lmaydi.',
        'Удалить все данные из этого браузера (классы, учеников, баллы, школу и подписи)? Это действие необратимо.'
      ),
      () => {
        Object.values(STORAGE_KEYS).forEach((k) => {
          if (k !== STORAGE_KEYS.THEME && k !== STORAGE_KEYS.LANG && k !== STORAGE_KEYS.YAN) {
            localStorage.removeItem(k);
          }
        });
        setStore(createDefaultClassesStore());
        setSifat(createDefaultSifatState());
        setHisobot(createDefaultHisobotState());
        setNatijalar(createDefaultNatijalarState());
        setSteps({ bsb: 1, chsb: 1 });
        setView('home');
        showToast(tr('Barcha ma’lumotlar tozalandi', 'Все данные очищены'));
      },
      true
    );
  }, [askConfirm, showToast, tr]);

  const navItems: { key: ViewKey; label: string; icon: React.ReactNode }[] = [
    { key: 'home', label: tr('Bosh sahifa', 'Главная'), icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'cls', label: tr('Sinflarim', 'Мои классы'), icon: <Users className="h-4 w-4" /> },
    { key: 'bsb', label: tr('BSB', 'СОР (BSB)'), icon: <ClipboardCheck className="h-4 w-4" /> },
    { key: 'chsb', label: tr('CHSB', 'СОЧ (CHSB)'), icon: <BarChart3 className="h-4 w-4" /> },
    { key: 'dg', label: tr('Diagnostika', 'Диагностика'), icon: <Activity className="h-4 w-4" /> },
    { key: 'sf', label: tr('Sifat tahlili', 'Анализ качества'), icon: <Percent className="h-4 w-4" /> },
    { key: 'hb', label: tr('Yillik hisobot', 'Годовой отчёт'), icon: <CalendarRange className="h-4 w-4" /> },
    { key: 'nj', label: tr('Natijalar jadvali', 'Таблица результатов'), icon: <Table2 className="h-4 w-4" /> },
  ];

  const helpItems: { key: ViewKey; label: string; icon: React.ReactNode }[] = [
    { key: 'help', label: tr('Qo‘llanma', 'Справка'), icon: <BookOpen className="h-4 w-4" /> },
    { key: 'set', label: tr('Sozlamalar', 'Настройки'), icon: <Settings className="h-4 w-4" /> },
    { key: 'author', label: tr('Muallif', 'Об авторе'), icon: <UserRound className="h-4 w-4" /> },
  ];

  const isWorkView = view === 'bsb' || view === 'chsb' || view === 'dg';
  const [pageTitle, pageCrumb] = TITLES[view][lang];

  return (
    <LangContext.Provider value={i18n}>
      <div className="min-h-screen bg-[#f5f4fd] text-[#16123a] dark:bg-[#0f0d22] dark:text-[#ecebff]">
        <div className="flex min-h-screen">
          {/* Mobile Backdrop */}
          {drawerOpen && (
            <div
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-[#160a52]/60 backdrop-blur-xs lg:hidden"
            />
          )}

          {/* Sidebar Navigation */}
          <aside
            className={`no-print fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col bg-[#160a52] px-3 py-4 text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-[228px] lg:translate-x-0 ${
              drawerOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {/* Brand Logo */}
            <div className="mb-5 flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="flex items-center gap-3 text-left"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#6366f1] to-[#4338ca] shadow-md">
                  <GraduationCap className="h-5 w-5 text-[#fde047]" />
                </div>
                <div>
                  <div className="text-lg font-extrabold tracking-tight leading-none">
                    BSB<span className="text-[#fde047]">MASTER</span>
                  </div>
                  <div className="mt-1 text-[10px] font-bold tracking-wider text-white/60">
                    {tr('O‘QITUVCHI KABINETI', 'КАБИНЕТ УЧИТЕЛЯ')}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 lg:hidden"
                aria-label={tr('Menyuni yopish', 'Закрыть меню')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Nav Links */}
            <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
              <div className="px-2.5 pb-1 text-[10px] font-bold tracking-widest text-white/45">
                {tr('ISH BO‘LIMLARI', 'РАЗДЕЛЫ РАБОТЫ')}
              </div>
              {navItems.map((item) => {
                const active = view === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavigate(item.key)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#4f46e5] text-white shadow-sm'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <div className="px-2.5 pb-1 pt-3 text-[10px] font-bold tracking-widest text-white/45">
                {tr('YORDAM', 'ПОМОЩЬ')}
              </div>
              {helpItems.map((item) => {
                const active = view === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavigate(item.key)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#4f46e5] text-white shadow-sm'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              {/* Compact Yandex RSYA Sidebar Ad Slot */}
              <YandexAdSlot
                slotId="yandex_rtb_sidebar"
                blockId={yanConfig.sidebarId}
                enabled={yanConfig.enabled}
                showPlaceholder={yanConfig.showPlaceholders}
                variant="sidebar"
                isDark={isDarkResolved}
                onConfigure={() => handleNavigate('set')}
                className="mt-3"
              />
            </div>

            {/* Sidebar Footer: Current Class + Wipe */}
            <div className="mt-3 space-y-2 rounded-2xl border border-white/10 bg-white/5 p-3">
              <div>
                <div className="text-[10px] font-bold tracking-wider text-white/50">
                  {tr('JORIY SINF', 'ТЕКУЩИЙ КЛАСС')}
                </div>
                <div className="mt-0.5 truncate text-sm font-extrabold text-white">
                  {currentClassName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleNavigate('cls')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#fde047] py-2 text-xs font-extrabold text-[#16123a] transition-colors hover:bg-amber-300"
              >
                <Users className="h-3.5 w-3.5" />
                {tr('Sinflarim', 'Мои классы')}
              </button>
              <button
                type="button"
                onClick={handleWipeAllData}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-white/55 transition-colors hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
                {tr('Ma’lumotlarni tozalash', 'Очистить данные')}
              </button>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
            {/* Top Bar */}
            <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#ecebf3] bg-white/90 px-4 py-3 backdrop-blur-md dark:border-[#2b2750] dark:bg-[#18152f]/90 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label={tr('Menyu', 'Меню')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#ecebf3] text-[#16123a] hover:bg-[#f5f4fd] dark:border-[#2b2750] dark:text-[#ecebff] dark:hover:bg-[#221e40] lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
                    {pageTitle}
                  </h1>
                  <p className="truncate text-xs font-medium text-[#8a87a6] dark:text-[#9d9abb]">
                    {pageCrumb}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {/* Language Switcher: Strictly ONLY Uzbek and Russian */}
                <div
                  role="group"
                  aria-label={tr('Sayt tili', 'Язык интерфейса')}
                  className="inline-flex h-10 items-center rounded-xl border border-[#ecebf3] bg-[#f5f4fd] p-1 dark:border-[#2b2750] dark:bg-[#221e40]"
                >
                  {LANG_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLang(opt.code)}
                      title={opt.label}
                      className={`h-8 rounded-lg px-2.5 text-xs font-extrabold transition-colors ${
                        lang === opt.code
                          ? 'bg-white text-[#4f46e5] shadow-xs dark:bg-[#18152f] dark:text-[#fde047]'
                          : 'text-[#5d5a78] hover:text-[#16123a] dark:text-[#9d9abb] dark:hover:text-white'
                      }`}
                    >
                      {opt.short}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  title={tr(
                    `Ko‘rinish: ${
                      theme === 'dark'
                        ? 'Tungi rejim'
                        : theme === 'light'
                        ? 'Kunduzgi rejim'
                        : 'Avto'
                    }`,
                    `Тема: ${
                      theme === 'dark'
                        ? 'Тёмная'
                        : theme === 'light'
                        ? 'Светлая'
                        : 'Авто'
                    }`
                  )}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#ecebf3] bg-white px-3 text-xs font-bold text-[#16123a] transition-colors hover:bg-[#f5f4fd] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                >
                  {theme === 'auto' ? (
                    <Monitor className="h-4 w-4 text-[#4f46e5] dark:text-[#8079ff]" />
                  ) : theme === 'light' ? (
                    <Sun className="h-4 w-4 text-amber-500" />
                  ) : (
                    <Moon className="h-4 w-4 text-indigo-400" />
                  )}
                  <span className="hidden sm:inline">
                    {theme === 'auto'
                      ? tr('Avto', 'Авто')
                      : theme === 'light'
                      ? tr('Kunduzgi', 'Светлая')
                      : tr('Tungi', 'Тёмная')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('cls')}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#4f46e5] px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#4338ca] whitespace-nowrap sm:px-4"
                >
                  <GraduationCap className="h-4 w-4" />
                  <span>{currentClassName.replace(/ (sinf|класс)$/i, '')}</span>
                </button>
              </div>
            </header>

            {/* Page Viewport */}
            <main className="flex w-full max-w-none flex-1 flex-col justify-between gap-6 p-2.5 sm:p-4">
              <div>
                {view === 'home' && (
                  <HomeView
                    store={store}
                    yanConfig={yanConfig}
                    isDark={isDarkResolved}
                    onNavigate={handleNavigate}
                    onSwitchClass={handleSwitchClass}
                    onNewClass={handleOpenNewClassModal}
                    onWipeData={handleWipeAllData}
                  />
                )}

                {view === 'cls' && (
                  <ClassesView
                    store={store}
                    onNewClass={handleOpenNewClassModal}
                    onDeleteClass={handleDeleteClass}
                    onOpenModeForClass={handleOpenModeForClass}
                    onViewHistory={(id) => setHistoryClassId(id)}
                  />
                )}

                {isWorkView && (
                  <WorkView
                    mode={view as ModeKey}
                    store={store}
                    data={activeData}
                    step={view === 'dg' ? 1 : steps[view as 'bsb' | 'chsb']}
                    oneMode={oneMode}
                    onStepChange={(s) => {
                      if (view === 'bsb' || view === 'chsb') {
                        setSteps((prev) => ({ ...prev, [view]: s }));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    onOneModeChange={(val) => setOneMode(val)}
                    onUpdateData={updateActiveData}
                    onSwitchClass={handleSwitchClass}
                    onNewClass={handleOpenNewClassModal}
                    onSaveToHistory={handleSaveToHistory}
                    onOpenHistory={() => setHistoryClassId(activeRecord.id)}
                    onOpenHistoryEntry={(entry) => handleOpenHistoryEntry(activeRecord.id, entry)}
                    onToast={showToast}
                    onAskConfirm={askConfirm}
                  />
                )}

                {view === 'sf' && (
                  <SifatView
                    sifat={sifat}
                    schoolName={activeData.school}
                    onChange={setSifat}
                    onToast={showToast}
                  />
                )}

                {view === 'hb' && (
                  <HisobotView
                    hisobot={hisobot}
                    schoolName={activeData.school}
                    onChange={setHisobot}
                    onToast={showToast}
                    onAskConfirm={askConfirm}
                  />
                )}

                {view === 'nj' && (
                  <NatijalarView
                    natijalar={natijalar}
                    thresholds={activeData.th}
                    onChange={setNatijalar}
                    onToast={showToast}
                    onAskConfirm={askConfirm}
                  />
                )}

                {view === 'set' && (
                  <SettingsView
                    thresholds={activeData.th}
                    theme={theme}
                    yanConfig={yanConfig}
                    onSaveThresholds={(nextTh) => {
                      updateActiveData((prev) => ({ ...prev, th: nextTh }));
                      showToast(
                        tr(
                          `Baho chegaralari saqlandi: ${nextTh.join(' · ')}`,
                          `Пороги оценок сохранены: ${nextTh.join(' · ')}`
                        )
                      );
                    }}
                    onThemeChange={(m) => {
                      setTheme(m);
                      showToast(tr('Ko‘rinish rejimi yangilandi', 'Тема оформления обновлена'));
                    }}
                    onYanConfigChange={(next) => {
                      setYanConfig(next);
                      showToast(
                        tr(
                          'Yandex reklama sozlamalari saqlandi',
                          'Настройки рекламы Яндекса сохранены'
                        )
                      );
                    }}
                    onWipeData={handleWipeAllData}
                  />
                )}

                {view === 'help' && <HelpView />}

                {view === 'author' && <AuthorView />}
              </div>

              {/* Clean bottom Yandex RSYA Banner Zone for inner pages */}
              {view !== 'home' && (
                <YandexAdSlot
                  slotId="yandex_rtb_content_bottom"
                  blockId={yanConfig.contentBottomId}
                  enabled={yanConfig.enabled}
                  showPlaceholder={yanConfig.showPlaceholders}
                  variant="banner"
                  isDark={isDarkResolved}
                  onConfigure={() => handleNavigate('set')}
                />
              )}
            </main>
          </div>
        </div>

        {/* Mobile Bottom Nav Bar (compact <= 64px) */}
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#ecebf3] bg-white/95 backdrop-blur-md dark:border-[#2b2750] dark:bg-[#18152f]/95 lg:hidden">
          {[
            { key: 'home' as ViewKey, label: tr('Asosiy', 'Главная'), icon: <LayoutDashboard className="h-4 w-4" /> },
            { key: 'bsb' as ViewKey, label: tr('BSB', 'СОР'), icon: <ClipboardCheck className="h-4 w-4" /> },
            { key: 'chsb' as ViewKey, label: tr('CHSB', 'СОЧ'), icon: <BarChart3 className="h-4 w-4" /> },
            { key: 'cls' as ViewKey, label: tr('Sinflar', 'Классы'), icon: <Users className="h-4 w-4" /> },
          ].map((item) => {
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavigate(item.key)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold ${
                  active
                    ? 'text-[#4f46e5] dark:text-[#8079ff]'
                    : 'text-[#8a87a6] dark:text-[#9d9abb]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold text-[#8a87a6] dark:text-[#9d9abb]"
          >
            <Menu className="h-4 w-4" />
            <span>{tr('Menyu', 'Меню')}</span>
          </button>
        </nav>

        {/* Toast Notification with optional Undo */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 left-1/2 z-50 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-[#160a52] px-4 py-2.5 text-xs font-semibold text-white shadow-xl lg:bottom-6"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#fde047]" />
            <span className="truncate">{toast.msg}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.undo;
                  setToast(null);
                  fn?.();
                }}
                className="shrink-0 rounded-lg bg-[#fde047] px-2.5 py-1 text-[11px] font-extrabold text-[#16123a]"
              >
                {tr('Qaytarish', 'Отменить')}
              </button>
            )}
          </div>
        )}

        {/* Confirm Modal */}
        <ConfirmModal
          open={confirmState.open}
          message={confirmState.message}
          danger={confirmState.danger}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        />

        {/* New Class Modal */}
        <NewClassModal
          open={newClassOpen}
          onClose={() => setNewClassOpen(false)}
          onCreate={handleCreateClassFromModal}
        />

        {/* Class History Modal */}
        <ClassHistoryModal
          open={!!historyClassId}
          record={store.list.find((r) => r.id === historyClassId) || null}
          onClose={() => setHistoryClassId(null)}
          onOpenEntry={handleOpenHistoryEntry}
          onDeleteEntry={handleDeleteHistoryEntry}
          onToast={showToast}
        />
      </div>
    </LangContext.Provider>
  );
}
