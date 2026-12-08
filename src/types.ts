export type ModeKey = 'bsb' | 'chsb' | 'dg';
export type ViewKey =
  | 'home'
  | 'cls'
  | 'bsb'
  | 'chsb'
  | 'dg'
  | 'sf'
  | 'hb'
  | 'nj'
  | 'help'
  | 'set'
  | 'author';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type Lang = 'uz' | 'ru';
export type CognitiveLevel = 'B' | 'Q' | 'M';

export interface YandexAdConfig {
  enabled: boolean;
  homeBannerId: string;
  contentBottomId: string;
  sidebarId: string;
  showPlaceholders: boolean;
}

export interface Student {
  id: number;
  name: string;
  sc: {
    bsb?: (number | '')[];
    chsb?: (number | '')[];
    chsbPts?: (number | '')[];
  };
}

export interface BsbModeConfig {
  date: string;
  cls: string;
  sub: string;
  q: string;
  no: string;
  grp: string;
  n: number;
  max: number[];
}

export interface ChsbModeConfig {
  date: string;
  cls: string;
  sub: string;
  q: string;
  no: string;
  grp: string;
  n: number;
  cnt: Record<CognitiveLevel, number>;
  pts: Record<CognitiveLevel, number>;
  lv: CognitiveLevel[];
  order?: CognitiveLevel[];
  max?: number[];
  scoreInput?: 'toggle' | 'points';
  note: string;
}

export interface DiagCol {
  name: string;
  date: string;
  max: number;
  v: Record<number, number>;
}

export interface DiagConfig {
  date: string;
  cls: string;
  sub: string;
  q: string;
  cols: DiagCol[];
}

export interface ClassHistoryEntry {
  id: string;
  mode: 'bsb' | 'chsb';
  createdAt: string;
  title: string;
  date: string;
  sub: string;
  quarter: string;
  no: string;
  grp: string;
  studentCount: number;
  maxTotal: number;
  avgPercent: number;
  ozlPercent: number;
  sifatPercent: number;
  config: BsbModeConfig | ChsbModeConfig;
  students: Student[];
}

export interface ClassData {
  school: string;
  sig: [string, string, string];
  th: [number, number, number];
  mode: ModeKey;
  uid: number;
  modes: {
    bsb: BsbModeConfig;
    chsb: ChsbModeConfig;
    dg: DiagConfig;
  };
  lists: {
    bsb: Student[];
    chsb: Student[];
    dg: Student[];
  };
  history?: ClassHistoryEntry[];
}

export interface ClassRecord {
  id: string;
  data: ClassData;
}

export interface ClassesStore {
  act: string;
  list: ClassRecord[];
}

export interface SifatRow {
  c: string;
  v: string[];
}

export interface SifatState {
  cols: string[];
  rows: SifatRow[];
  sub: string;
  period: string;
  metric: 'sifat' | 'ozl';
  chart: 'v' | 'h';
  arrows: boolean;
  teacher: string;
  title: string;
  note: string;
  noteAuto: boolean;
}

export interface HisobotRow {
  cls: string;
  sub: string;
  bsb: (number | null)[];
  chsb: (number | null)[];
}

export interface HisobotState {
  title: string;
  year: string;
  teacher: string;
  rows: HisobotRow[];
}

export interface NatijaColumn {
  key: string;
  label: string;
  max: number | null;
  kind: 'bsb' | 'chsb' | 'fb' | 'grade' | 'other';
}

export interface NatijaRow {
  id: number;
  name: string;
  scores: Record<string, number | string | null>;
  fb: number | null;
  grade: number | null;
}

export interface NatijalarState {
  school: string;
  cls: string;
  sub: string;
  quarter: string;
  teacher: string;
  year: string;
  columns: NatijaColumn[];
  rows: NatijaRow[];
}
