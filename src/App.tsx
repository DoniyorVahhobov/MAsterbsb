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
import type {
  ClassData,
  ClassHistoryEntry,
  ClassesStore,
  HisobotState,
  ModeKey,
  NatijalarState,
  SifatState,
  ThemeMode,
  ViewKey,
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

const STORAGE_KEYS = {
  CLASSES: 'smartbsb_classes_v2',
  SIFAT: 'smartbsb_sifat_v2',
  HISOBOT: 'smartbsb_hisobot_v2',
  NATIJALAR: 'smartbsb_natijalar_v2',
  UI: 'smartbsb_ui_v2',
  THEME: 'smartbsb_theme',
};

const TITLES: Record<ViewKey, [string, string]> = {
  home: ['Bosh sahifa', 'Kabinet'],
  cls: ['Sinflarim', 'Shu brauzerda saqlangan sinflar'],
  bsb: ['BSB hisoboti', 'Bo‘lim bo‘yicha summativ baholash'],
  chsb: ['CHSB hisoboti', 'Choraklik summativ baholash'],
  dg: ['Diagnostika', 'BSB va CHSB natijalari bitta jadvalda'],
  sf: ['Sifat tahlili', 'Sinflar kesimida A4 tahliliy hujjat'],
  hb: ['Yillik hisobot', 'BSB va CHSB yillik diagramma va jadval'],
  nj: ['Natijalar jadvali', 'eMaktab jurnalidan baholar tahlili'],
  help: ['Qo‘llanma', 'Foydalanish bo‘yicha yo‘riqnoma'],
  set: ['Sozlamalar', 'Baho chegaralari va ko‘rinish'],
  author: ['Muallif', 'Loyiha muallifi haqida ma’lumot'],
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
  const currentClassName = getClassName(activeData);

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
        `${payload.clsName} yaratildi${
          payload.students.length ? ` (${payload.students.length} ta o‘quvchi)` : ''
        }`
      );
    },
    [showToast]
  );

  const handleSwitchClass = useCallback(
    (id: string) => {
      const found = store.list.find((x) => x.id === id);
      if (!found) return;
      setStore((prev) => ({ ...prev, act: id }));
      showToast(`${getClassName(found.data)} tanlandi`);
    },
    [store.list, showToast]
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
      showToast(`${getClassName(found.data)} · ${targetMode.toUpperCase()} ochildi`);
    },
    [store.list, showToast]
  );

  const handleSaveToHistory = useCallback(
    (targetMode: 'bsb' | 'chsb', silent = false) => {
      const students = activeData.lists[targetMode];
      if (!students.length) {
        if (!silent) showToast("Avval o‘quvchilar ro‘yxatini qo‘shing");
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
            ? `${titleMsg} sinf tarixida yangilandi`
            : `${titleMsg} sinf tarixiga saqlandi`
        );
      }
    },
    [activeData.lists, updateActiveData, showToast]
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
      showToast(`Tarixdan ochildi: ${entry.title}`);
    },
    [showToast]
  );

  const handleDeleteHistoryEntry = useCallback(
    (classId: string, entryId: string) => {
      askConfirm(
        'Ushbu yozuv sinf tarixidan o‘chirilsinmi?',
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
          showToast('Yozuv tarixdan o‘chirildi');
        },
        true
      );
    },
    [askConfirm, showToast]
  );

  const handleDeleteClass = useCallback(
    (id: string) => {
      const target = store.list.find((x) => x.id === id);
      if (!target || id === store.act) return;
      askConfirm(
        `«${getClassName(target.data)}» sinfi va undagi barcha ballar o‘chirilsinmi?`,
        () => {
          setStore((prev) => ({
            ...prev,
            list: prev.list.filter((x) => x.id !== id),
          }));
          showToast('Sinf o‘chirildi');
        },
        true
      );
    },
    [store.list, store.act, askConfirm, showToast]
  );

  const handleWipeAllData = useCallback(() => {
    askConfirm(
      'Bu brauzerdagi barcha ma’lumotlaringiz (sinflar, o‘quvchilar, ballar, maktab va imzolar) o‘chirilsinmi? Buni qaytarib bo‘lmaydi.',
      () => {
        Object.values(STORAGE_KEYS).forEach((k) => {
          if (k !== STORAGE_KEYS.THEME) localStorage.removeItem(k);
        });
        setStore(createDefaultClassesStore());
        setSifat(createDefaultSifatState());
        setHisobot(createDefaultHisobotState());
        setNatijalar(createDefaultNatijalarState());
        setSteps({ bsb: 1, chsb: 1 });
        setView('home');
        showToast('Barcha ma’lumotlar tozalandi');
      },
      true
    );
  }, [askConfirm, showToast]);

  const navItems: { key: ViewKey; label: string; icon: React.ReactNode }[] = [
    { key: 'home', label: 'Bosh sahifa', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'cls', label: 'Sinflarim', icon: <Users className="h-4 w-4" /> },
    { key: 'bsb', label: 'BSB', icon: <ClipboardCheck className="h-4 w-4" /> },
    { key: 'chsb', label: 'CHSB', icon: <BarChart3 className="h-4 w-4" /> },
    { key: 'dg', label: 'Diagnostika', icon: <Activity className="h-4 w-4" /> },
    { key: 'sf', label: 'Sifat tahlili', icon: <Percent className="h-4 w-4" /> },
    { key: 'hb', label: 'Yillik hisobot', icon: <CalendarRange className="h-4 w-4" /> },
    { key: 'nj', label: 'Natijalar jadvali', icon: <Table2 className="h-4 w-4" /> },
  ];

  const helpItems: { key: ViewKey; label: string; icon: React.ReactNode }[] = [
    { key: 'help', label: 'Qo‘llanma', icon: <BookOpen className="h-4 w-4" /> },
    { key: 'set', label: 'Sozlamalar', icon: <Settings className="h-4 w-4" /> },
    { key: 'author', label: 'Muallif', icon: <UserRound className="h-4 w-4" /> },
  ];

  const isWorkView = view === 'bsb' || view === 'chsb' || view === 'dg';
  const [pageTitle, pageCrumb] = TITLES[view];

  return (
    <div className="min-h-screen bg-[#f5f4fd] text-[#16123a] dark:bg-[#0f0d22] dark:text-[#ecebff]">
      <div className="flex min-h-screen">
        {/* Mobile Backdrop */}
        {drawerOpen && (
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-[#160a52]/60 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* Sidebar Navigation (252px) */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col bg-[#160a52] px-3 py-4 text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-[224px] lg:translate-x-0 ${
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
                  O‘QITUVCHI KABINETI
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 lg:hidden"
              aria-label="Menyuni yopish"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Nav Links */}
          <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-bold tracking-widest text-white/45">
              ISH BO‘LIMLARI
            </div>
            {navItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-semibold transition-colors whitespace-nowrap ${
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

            <div className="px-2.5 pb-1 pt-4 text-[10px] font-bold tracking-widest text-white/45">
              YORDAM
            </div>
            {helpItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-semibold transition-colors whitespace-nowrap ${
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
          </div>

          {/* Sidebar Footer: Current Class + Wipe */}
          <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-3">
            <div>
              <div className="text-[10px] font-bold tracking-wider text-white/50">
                JORIY SINF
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
              Sinflarim
            </button>
            <button
              type="button"
              onClick={handleWipeAllData}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-white/55 transition-colors hover:text-rose-300"
            >
              <Trash2 className="h-3 w-3" />
              Ma’lumotlarni tozalash
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#ecebf3] bg-white/90 px-4 py-3 backdrop-blur-md dark:border-[#2b2750] dark:bg-[#18152f]/90 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Menyu"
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

            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                title={`Ko‘rinish: ${
                  theme === 'dark' ? 'Tungi rejim' : theme === 'light' ? 'Kunduzgi rejim' : 'Avto'
                }`}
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
                  {theme === 'auto' ? 'Avto' : theme === 'light' ? 'Kunduzgi' : 'Tungi'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('cls')}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#4f46e5] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#4338ca] whitespace-nowrap"
              >
                <GraduationCap className="h-4 w-4" />
                <span>{currentClassName.replace(/ sinf$/i, '')}</span>
              </button>
            </div>
          </header>

          {/* Page Viewport */}
          <main className="w-full max-w-none flex-1 p-2.5 sm:p-4">
            {view === 'home' && (
              <HomeView
                store={store}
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
                onSaveThresholds={(nextTh) => {
                  updateActiveData((prev) => ({ ...prev, th: nextTh }));
                  showToast(`Baho chegaralari saqlandi: ${nextTh.join(' · ')}`);
                }}
                onThemeChange={(m) => {
                  setTheme(m);
                  showToast('Ko‘rinish rejimi yangilandi');
                }}
                onWipeData={handleWipeAllData}
              />
            )}

            {view === 'help' && <HelpView />}

            {view === 'author' && <AuthorView />}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Nav Bar (compact <= 64px) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#ecebf3] bg-white/95 backdrop-blur-md dark:border-[#2b2750] dark:bg-[#18152f]/95 lg:hidden">
        {[
          { key: 'home' as ViewKey, label: 'Asosiy', icon: <LayoutDashboard className="h-4 w-4" /> },
          { key: 'bsb' as ViewKey, label: 'BSB', icon: <ClipboardCheck className="h-4 w-4" /> },
          { key: 'chsb' as ViewKey, label: 'CHSB', icon: <BarChart3 className="h-4 w-4" /> },
          { key: 'cls' as ViewKey, label: 'Sinflar', icon: <Users className="h-4 w-4" /> },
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
          <span>Menyu</span>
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
              Qaytarish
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
  );
}
