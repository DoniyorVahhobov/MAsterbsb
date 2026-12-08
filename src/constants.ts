import type {
  ClassData,
  ClassesStore,
  CognitiveLevel,
  HisobotState,
  NatijalarState,
  SifatState,
} from './types';

export const SUBJECTS: string[] = [
  'Adabiyot',
  'Algebra',
  'Astronomiya',
  'Biologiya',
  'Chizmachilik',
  'CHQBT',
  'Davlat va huquq asoslari',
  'Fizika',
  'Fransuz tili',
  'Geografiya',
  'Geometriya',
  'Informatika',
  'Ingliz tili',
  'Iqtisodiyot',
  'Jahon tarixi',
  'Jismoniy tarbiya',
  'Kelajak soati',
  'Kimyo',
  'Matematika',
  'Musiqa madaniyati',
  'Nemis tili',
  'Ona tili',
  "O'zbekiston tarixi",
  'Rus tili',
  'Tabiiy fan',
  'Tadbirkorlik asoslari',
  'Tarbiya',
  'Tarix',
  "Tasviriy san'at",
  'Texnologiya',
];

export const QUARTERS: string[] = [
  '1-chorak',
  '2-chorak',
  '3-chorak',
  '4-chorak',
  'Yarim yillik',
  '1 yillik',
];

export const GROUPS: string[] = [
  'Butun sinf',
  '1-guruh',
  '2-guruh',
  "O'g'il bolalar",
  'Qiz bolalar',
];

export const SIFAT_PERIODS: string[] = [
  'I-chorak',
  'II-chorak',
  'III-chorak',
  'IV-chorak',
  'I-yarim yillik',
  'II-yarim yillik',
  'Yillik',
];

export const DEFAULT_THRESHOLDS: [number, number, number] = [86, 66, 30];

export const LEVEL_INFO: [CognitiveLevel, string, string][] = [
  ['B', 'Bilish', '#dc2626'],
  ['Q', "Qo'llash", '#d97706'],
  ['M', 'Mulohaza', '#059669'],
];

export const LEVEL_COLORS: Record<CognitiveLevel, string> = {
  B: '#dc2626',
  Q: '#d97706',
  M: '#059669',
};

export const DG_PALETTE = [
  '#4f81bd',
  '#c0504d',
  '#9bbb59',
  '#8064a2',
  '#4bacc6',
  '#f79646',
];

export const SIFAT_COLORS = [
  '#1f77b4',
  '#ff7f0e',
  '#2ca02c',
  '#d62728',
  '#9467bd',
  '#8c564b',
];

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createEmptyClassData(school = '', sig: [string, string, string] = ['', '', ''], th: [number, number, number] = [...DEFAULT_THRESHOLDS]): ClassData {
  const today = todayIso();
  return {
    school,
    sig: [...sig],
    th: [...th],
    mode: 'bsb',
    uid: 1,
    modes: {
      bsb: {
        date: today,
        cls: '',
        sub: '',
        q: '1-chorak',
        no: '1',
        grp: 'Butun sinf',
        n: 4,
        max: [5, 5, 10, 5],
      },
      chsb: {
        date: today,
        cls: '',
        sub: '',
        q: '1-chorak',
        no: '1',
        grp: 'Butun sinf',
        n: 6,
        cnt: { B: 2, Q: 2, M: 2 },
        pts: { B: 5, Q: 5, M: 10 },
        lv: ['B', 'B', 'Q', 'Q', 'M', 'M'],
        order: ['B', 'Q', 'M'],
        scoreInput: 'toggle',
        note: '',
      },
      dg: {
        date: today,
        cls: '',
        sub: '',
        q: '1-chorak',
        cols: [
          { name: 'BSB-1', date: '', max: 25, v: {} },
          { name: 'BSB-2', date: '', max: 25, v: {} },
          { name: 'CHSB', date: '', max: 40, v: {} },
        ],
      },
    },
    lists: {
      bsb: [],
      chsb: [],
      dg: [],
    },
    history: [],
  };
}

export function createDefaultClassesStore(): ClassesStore {
  return {
    act: 'cls-1',
    list: [
      {
        id: 'cls-1',
        data: createEmptyClassData(),
      },
    ],
  };
}

export function createDefaultSifatState(teacher = ''): SifatState {
  return {
    cols: ['BSB', 'CHSB'],
    rows: [
      { c: '', v: ['', ''] },
      { c: '', v: ['', ''] },
      { c: '', v: ['', ''] },
    ],
    sub: '',
    period: 'I-chorak',
    metric: 'sifat',
    chart: 'v',
    arrows: true,
    teacher,
    title: '',
    note: '',
    noteAuto: true,
  };
}

export function createDefaultHisobotState(school = '', teacher = ''): HisobotState {
  return {
    title: school,
    year: '',
    teacher,
    rows: [],
  };
}

export function createDefaultNatijalarState(school = '', teacher = ''): NatijalarState {
  return {
    school,
    cls: '',
    sub: '',
    quarter: '1-chorak',
    teacher,
    year: '',
    columns: [
      { key: 'bsb1', label: 'BSB-1', max: 25, kind: 'bsb' },
      { key: 'bsb2', label: 'BSB-2', max: 25, kind: 'bsb' },
      { key: 'chsb', label: 'CHSB', max: 40, kind: 'chsb' },
    ],
    rows: [],
  };
}
