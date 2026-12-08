import React, { createContext, useContext } from 'react';
import type { CognitiveLevel, Lang, YandexAdConfig } from './types';

export const LANG_OPTIONS: { code: Lang; label: string; short: string }[] = [
  { code: 'uz', label: 'O‘zbekcha', short: "O'Z" },
  { code: 'ru', label: 'Русский', short: 'RU' },
];

export const DEFAULT_YAN_CONFIG: YandexAdConfig = {
  enabled: true,
  homeBannerId: '',
  contentBottomId: '',
  sidebarId: '',
  showPlaceholders: true,
};

const SUBJECT_RU: Record<string, string> = {
  Adabiyot: 'Литература',
  Algebra: 'Алгебра',
  Astronomiya: 'Астрономия',
  Biologiya: 'Биология',
  Chizmachilik: 'Черчение',
  CHQBT: 'НВП (CHQBT)',
  'Davlat va huquq asoslari': 'Основы государства и права',
  Fizika: 'Физика',
  'Fransuz tili': 'Французский язык',
  Geografiya: 'География',
  Geometriya: 'Геометрия',
  Informatika: 'Информатика',
  'Ingliz tili': 'Английский язык',
  Iqtisodiyot: 'Экономика',
  'Jahon tarixi': 'Всемирная история',
  'Jismoniy tarbiya': 'Физическая культура',
  'Kelajak soati': 'Час будущего',
  Kimyo: 'Химия',
  Matematika: 'Математика',
  'Musiqa madaniyati': 'Музыкальная культура',
  'Nemis tili': 'Немецкий язык',
  'Ona tili': 'Родной язык',
  "O'zbekiston tarixi": 'История Узбекистана',
  'Rus tili': 'Русский язык',
  'Tabiiy fan': 'Естествознание',
  'Tadbirkorlik asoslari': 'Основы предпринимательства',
  Tarbiya: 'Воспитание',
  Tarix: 'История',
  "Tasviriy san'at": 'Изобразительное искусство',
  Texnologiya: 'Технология',
};

const QUARTER_RU: Record<string, string> = {
  '1-chorak': '1-четверть',
  '2-chorak': '2-четверть',
  '3-chorak': '3-четверть',
  '4-chorak': '4-четверть',
  'Yarim yillik': 'Полугодие',
  '1 yillik': 'Годовая',
};

const SIFAT_PERIOD_RU: Record<string, string> = {
  'I-chorak': 'I четверть',
  'II-chorak': 'II четверть',
  'III-chorak': 'III четверть',
  'IV-chorak': 'IV четверть',
  'I-yarim yillik': 'I полугодие',
  'II-yarim yillik': 'II полугодие',
  Yillik: 'Годовая',
};

const GROUP_RU: Record<string, string> = {
  'Butun sinf': 'Весь класс',
  '1-guruh': '1-группа',
  '2-guruh': '2-группа',
  "O'g'il bolalar": 'Мальчики',
  'Qiz bolalar': 'Девочки',
};

const LEVEL_RU: Record<CognitiveLevel, string> = {
  B: 'Знание',
  Q: 'Применение',
  M: 'Рассуждение',
};

const LEVEL_UZ: Record<CognitiveLevel, string> = {
  B: 'Bilish',
  Q: "Qo'llash",
  M: 'Mulohaza',
};

export interface I18nValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  tr: (uz: string, ru: string) => string;
  tSubject: (s: string) => string;
  tQuarter: (q: string) => string;
  tSifatPeriod: (p: string) => string;
  tGroup: (g: string) => string;
  tLevel: (l: CognitiveLevel) => string;
}

export function createI18nValue(lang: Lang, setLang: (l: Lang) => void): I18nValue {
  const tr = (uz: string, ru: string) => (lang === 'ru' ? ru : uz);
  return {
    lang,
    setLang,
    tr,
    tSubject: (s: string) => (lang === 'ru' ? SUBJECT_RU[s] || s : s),
    tQuarter: (q: string) => (lang === 'ru' ? QUARTER_RU[q] || q : q),
    tSifatPeriod: (p: string) => (lang === 'ru' ? SIFAT_PERIOD_RU[p] || p : p),
    tGroup: (g: string) => (lang === 'ru' ? GROUP_RU[g] || g : g),
    tLevel: (l: CognitiveLevel) => (lang === 'ru' ? LEVEL_RU[l] : LEVEL_UZ[l]),
  };
}

export const LangContext = createContext<I18nValue>(
  createI18nValue('uz', () => {})
);

export function useI18n(): I18nValue {
  return useContext(LangContext);
}
