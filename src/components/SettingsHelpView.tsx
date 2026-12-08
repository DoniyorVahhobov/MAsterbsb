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
  MapPin,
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
import type { ThemeMode } from '../types';

export const AuthorCard: React.FC = () => (
  <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
          <UserRound className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold tracking-wider text-[#4f46e5] uppercase dark:text-[#8079ff]">
            Muallif
          </div>
          <h3 className="text-lg font-extrabold text-[#16123a] dark:text-[#ecebff]">
            Vahhobov Doniyor
          </h3>
          <p className="text-sm font-medium leading-relaxed text-[#5d5a78] dark:text-[#bbb8d6]">
            Toshkent tumani 14-sonli umumiy o‘rta ta’lim maktabi Informatika fani o‘qituvchisi
            Vahhobov Doniyor
          </p>
          <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold text-[#8a87a6] dark:text-[#9d9abb]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#4f46e5] dark:text-[#8079ff]" />
              Toshkent tumani 14-sonli umumiy o‘rta ta’lim maktabi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Informatika fani o‘qituvchisi
            </span>
          </div>
        </div>
      </div>

      <div className="shrink-0 space-y-1.5 sm:text-right">
        <div className="text-xs font-bold text-[#8a87a6] dark:text-[#9d9abb]">
          Bog‘lanish uchun Telegram:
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

export const AuthorView: React.FC = () => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          Muallif
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          BSBMASTER platformasi muallifi va bog‘lanish ma’lumotlari.
        </p>
      </div>
      <AuthorCard />
    </div>
  );
};

interface SettingsViewProps {
  thresholds: [number, number, number];
  theme: ThemeMode;
  onSaveThresholds: (next: [number, number, number]) => void;
  onThemeChange: (mode: ThemeMode) => void;
  onWipeData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  thresholds,
  theme,
  onSaveThresholds,
  onThemeChange,
  onWipeData,
}) => {
  const [vals, setVals] = useState<[string, string, string]>([
    String(thresholds[0]),
    String(thresholds[1]),
    String(thresholds[2]),
  ]);
  const [error, setError] = useState('');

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
      setError('Raqamlar 1 dan 100 gacha va kamayib borishi kerak: masalan 86, 66, 30');
      return;
    }
    setError('');
    onSaveThresholds(parsed);
  };

  const themeOptions: { key: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { key: 'light', label: 'Kunduzgi', icon: <Sun className="h-4 w-4" /> },
    { key: 'dark', label: 'Tungi', icon: <Moon className="h-4 w-4" /> },
    { key: 'auto', label: 'Avto', icon: <Monitor className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          Sozlamalar
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          Baho chegaralari, ko‘rinish rejimi va ma’lumotlarni boshqarish.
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
                Baho chegaralari (foizda)
              </h3>
              <p className="text-xs text-[#8a87a6]">
                Barcha hisobot va tahlillarda ishlatiladi
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {['«5» baho ≥', '«4» baho ≥', '«3» baho ≥'].map((lbl, idx) => (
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
              Saqlash
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] px-3.5 py-2 text-xs font-bold text-[#5d5a78] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#bbb8d6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Asliga qaytarish (86 · 66 · 30)
            </button>
          </div>
        </div>

        {/* Theme Mode */}
        <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Contrast className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                Ko‘rinish rejimi
              </h3>
              <p className="text-xs text-[#8a87a6]">
                Avto: kunduzi (07:00–19:00) yorug‘, kechasi qorong‘i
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

          <div className="mt-6 border-t border-[#ecebf3] pt-4 dark:border-[#2b2750]">
            <div className="flex items-start gap-2.5 text-xs text-[#5d5a78] dark:text-[#bbb8d6]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Barcha sinflar va ballar faqat brauzeringizda saqlanadi. Begona kompyuterda ishlagan bo‘lsangiz, ma’lumotlarni tozalang.
              </span>
            </div>
            <button
              type="button"
              onClick={onWipeData}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Barcha ma’lumotlarni o‘chirish
            </button>
          </div>
        </div>
      </div>

      {/* Author Section below Settings */}
      <AuthorCard />
    </div>
  );
};

export const HelpView: React.FC = () => {
  const [openIdx, setOpenIdx] = useState<number>(0);

  const items = [
    {
      icon: <ClipboardCheck className="h-4 w-4 text-indigo-600" />,
      q: 'BSB hisobotini qanday tayyorlayman?',
      a: '1) Ma’lumotlar qadamida maktab, sana, sinf, fan va BSB raqamini tanlang. 2) Savollar qadamida savollar soni (1–10) va maksimal ballarni kiriting. 3) O‘quvchilar qadamida eMaktab Excel faylini yuklang yoki ro‘yxatni yozing. 4) Ballar qadamida ballarni kiriting — barcha foiz va o‘rtacha ko‘rsatkichlar avtomatik hisoblanadi, Excel va PDF bir tugma bilan yuklanadi.',
    },
    {
      icon: <BarChart3 className="h-4 w-4 text-sky-600" />,
      q: 'CHSB qanday to‘ldiriladi?',
      a: 'Savollar qadamida Bilish (B), Qo‘llash (Q) va Mulohaza (M) savollari soni va har bir savol balini belgilang. Ballar qadamida to‘g‘ri javoblarni ✓ bilan belgilaysiz. Xulosa matni bo‘sh qoldirilsa, natijalarga qarab avtomatik yoziladi va 2 betlik A4 PDF tayyorlanadi.',
    },
    {
      icon: <Activity className="h-4 w-4 text-amber-600" />,
      q: 'Diagnostika va «⬇ olish» tugmasi nima?',
      a: 'BSB-1, BSB-2 va CHSB natijalari bitta jadval va 3D-uslubdagi diagrammada jamlanadi. Ustun ostidagi «⬇ olish» tugmasi joriy BSB yoki CHSB natijalarini shu ustunga avtomatik yuklaydi.',
    },
    {
      icon: <FileSpreadsheet className="h-4 w-4 text-emerald-600" />,
      q: 'eMaktab faylini qanday yuklayman?',
      a: 'eMaktab tizimidan kerakli sinf va fanning jurnalini Excel (.xls yoki .xlsx) formatida yuklab oling. O‘quvchilar qadamida, Yillik hisobotda yoki Natijalar jadvalida shu faylni tanlasangiz — ro‘yxat va BSB/CHSB ballari o‘zi olinadi.',
    },
    {
      icon: <Smartphone className="h-4 w-4 text-indigo-600" />,
      q: 'Telefonda qanday ishlayman?',
      a: 'Telefonda «Ballar» qadami avtomatik «Bittadan» rejimida ochiladi: har bir o‘quvchi alohida kartada, katta tezkor tugmalar bilan ko‘rinadi.',
    },
    {
      icon: <Users className="h-4 w-4 text-emerald-600" />,
      q: 'Bir nechta sinf bilan qanday ishlayman?',
      a: '«Sinflarim» bo‘limida «Yangi sinf» tugmasini bosing. Har sinfning BSB, CHSB va Diagnostika ma’lumotlari alohida saqlanadi.',
    },
    {
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
      q: 'Ro‘yxatdan o‘tish yoki token kerakmi?',
      a: 'Yo‘q! Ushbu kabinetda ro‘yxatdan o‘tish, Telegram kirish va tokenlar olib tashlangan. Barcha bo‘limlar (BSB, CHSB, Diagnostika, Sifat tahlili, Yillik hisobot, Natijalar jadvali) va PDF/Excel yuklab olishlar mutlaqo bepul va cheklovsiz.',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#16123a] dark:text-[#ecebff]">
          Qo‘llanma
        </h2>
        <p className="mt-1 text-sm text-[#5d5a78] dark:text-[#bbb8d6]">
          Platformadan foydalanish bo‘yicha qisqa va aniq yo‘riqnoma.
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
