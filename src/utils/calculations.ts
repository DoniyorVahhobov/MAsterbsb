import { LEVEL_INFO } from '../constants';
import type {
  ClassData,
  ClassHistoryEntry,
  ClassRecord,
  ClassesStore,
  CognitiveLevel,
  ModeKey,
  SifatState,
  Student,
} from '../types';

export function fmt1(x: number): string {
  return (Math.round(x * 10) / 10).toFixed(1);
}

export function fmtMax(x: number): string {
  return String(+(Math.round(x * 100) / 100).toFixed(2));
}

export function pct(x: number): string {
  return Math.round(x * 100 + 1e-7) + '%';
}

export function getAcademicYear(dateStr: string): number {
  let d = new Date(dateStr);
  if (isNaN(d.getTime())) d = new Date();
  return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
}

export function getQuestionMax(data: ClassData, mode: 'bsb' | 'chsb', index: number): number {
  if (mode === 'chsb') {
    const custom = data.modes.chsb.max?.[index];
    if (typeof custom === 'number' && custom > 0) return custom;
    const lv = data.modes.chsb.lv[index] || 'B';
    return data.modes.chsb.pts[lv] || 10;
  }
  return data.modes.bsb.max[index] ?? 10;
}

export function getChsbOrder(data: ClassData): CognitiveLevel[] {
  const ord = data.modes.chsb.order;
  if (
    Array.isArray(ord) &&
    ord.length === 3 &&
    (['B', 'Q', 'M'] as CognitiveLevel[]).every((k) => ord.includes(k))
  ) {
    return ord;
  }
  return ['B', 'Q', 'M'];
}

export function getModeMaxTotal(data: ClassData, mode: 'bsb' | 'chsb'): number {
  const n = data.modes[mode].n;
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += getQuestionMax(data, mode, i);
  }
  return Math.round(total * 1e4) / 1e4;
}

export function getStudentScoreCell(
  student: Student,
  mode: 'bsb' | 'chsb',
  index: number,
  data: ClassData
): number | null {
  const arr = student.sc[mode] || [];
  const val = arr[index];
  if (mode === 'chsb') {
    if (data.modes.chsb.scoreInput === 'points') {
      const ptsArr = student.sc.chsbPts || [];
      const pVal = ptsArr[index];
      if (pVal === '' || pVal == null) return 0;
      const num = Number(pVal);
      if (!isFinite(num) || num < 0) return 0;
      return Math.min(num, getQuestionMax(data, 'chsb', index));
    }
    return val === 1 ? getQuestionMax(data, 'chsb', index) : 0;
  }
  if (val === '' || val == null) return 0;
  const num = Number(val);
  return isFinite(num) ? num : 0;
}

export function getStudentTotal(
  student: Student,
  mode: 'bsb' | 'chsb',
  data: ClassData
): number {
  const n = data.modes[mode].n;
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += getStudentScoreCell(student, mode, i, data) || 0;
  }
  return Math.round(total * 1e4) / 1e4;
}

export function getGrade(percent: number, thresholds: [number, number, number]): 5 | 4 | 3 | 2 {
  const p = Math.round(percent * 10) / 10;
  if (p >= thresholds[0]) return 5;
  if (p >= thresholds[1]) return 4;
  if (p >= thresholds[2]) return 3;
  return 2;
}

export interface ChsbGroup {
  l: CognitiveLevel;
  qs: number[];
  max: number;
}

export function getChsbGroups(data: ClassData): ChsbGroup[] {
  const m = data.modes.chsb;
  const groups: ChsbGroup[] = [];
  for (let i = 0; i < m.n; i++) {
    const l: CognitiveLevel = m.lv[i] || 'B';
    if (!groups.length || groups[groups.length - 1].l !== l) {
      groups.push({ l, qs: [], max: 0 });
    }
    const g = groups[groups.length - 1];
    g.qs.push(i);
    g.max = Math.round((g.max + getQuestionMax(data, 'chsb', i)) * 1e4) / 1e4;
  }
  return groups;
}

export interface ChsbComputedData {
  idx: Record<CognitiveLevel, number[]>;
  lv: [CognitiveLevel, string, string][];
  mxL: Record<CognitiveLevel, number>;
  mx: number;
  rows: {
    s: Student;
    b: Record<CognitiveLevel, number>;
    t: number;
  }[];
}

export function computeChsbData(data: ClassData): ChsbComputedData {
  const m = data.modes.chsb;
  const idx: Record<CognitiveLevel, number[]> = { B: [], Q: [], M: [] };
  for (let i = 0; i < m.n; i++) {
    idx[m.lv[i] || 'B'].push(i);
  }
  const order = getChsbOrder(data);
  const orderedInfo = order
    .map((k) => LEVEL_INFO.find(([lk]) => lk === k)!)
    .filter(Boolean);
  const lv = orderedInfo.filter(([k]) => idx[k].length > 0);
  const mxL: Record<CognitiveLevel, number> = { B: 0, Q: 0, M: 0 };
  lv.forEach(([k]) => {
    mxL[k] =
      Math.round(
        idx[k].reduce((acc, i) => acc + getQuestionMax(data, 'chsb', i), 0) * 1e4
      ) / 1e4;
  });
  const rows = data.lists.chsb.map((s) => {
    const b: Record<CognitiveLevel, number> = { B: 0, Q: 0, M: 0 };
    lv.forEach(([k]) => {
      b[k] =
        Math.round(
          idx[k].reduce((acc, i) => acc + (getStudentScoreCell(s, 'chsb', i, data) || 0), 0) * 1e4
        ) / 1e4;
    });
    const t = Math.round(lv.reduce((acc, [k]) => acc + b[k], 0) * 1e4) / 1e4;
    return { s, b, t };
  });
  return { idx, lv, mxL, mx: getModeMaxTotal(data, 'chsb'), rows };
}

export function generateChsbAutoNote(data: ClassData): string {
  const d = computeChsbData(data);
  const rs = d.rows;
  if (!rs.length || d.mx <= 0) return '';
  const P = (x: number) => Math.round(x * 100 + 1e-7);
  const th = data.th || [86, 66, 30];
  const T = P(rs.reduce((a, r) => a + r.t / d.mx, 0) / rs.length);
  const lvStats = d.lv.map(([k, n]) => ({
    n,
    v: P(rs.reduce((a, r) => a + (d.mxL[k] > 0 ? r.b[k] / d.mxL[k] : 0), 0) / rs.length),
  }));
  const baho = T >= th[0] ? 'a’lo' : T >= th[1] ? 'yaxshi' : T >= th[2] ? 'qoniqarli' : 'past';
  let s = `Sinfning o‘rtacha o‘zlashtirishi ${T}% (${baho} daraja): ${lvStats
    .map((a) => `${a.n.toLowerCase()} — ${a.v}%`)
    .join(', ')}.`;
  const lowN = rs.filter((r) => P(r.t / d.mx) < th[2]).length;
  if (lowN) s += ` ${lowN} nafar o‘quvchi ${th[2]}% dan past natija ko‘rsatgan.`;
  let weak = lvStats.filter((a) => a.v < th[1]);
  if (!weak.length) weak = lvStats.filter((a) => a.v < T);
  if (!weak.length) {
    return (
      s +
      ' Barcha darajalar bo‘yicha natijalar yaxshi. Natijalarni saqlab qolish uchun mashg‘ulotlarni davom ettiramiz.'
    );
  }
  const nm = weak.map((a, i) => (i ? a.n.toLowerCase() : a.n));
  const joined = nm.length > 1 ? nm.slice(0, -1).join(', ') + ' va ' + nm[nm.length - 1] : nm[0];
  return (
    s +
    ` O‘quvchilar ${joined}da ko‘proq xatoliklarga yo‘l qo‘ygan. Bu bo‘shliqni bartaraf etish uchun ko‘proq amaliy mashqlar ishlashni kuchaytiramiz. Qo‘shimcha to‘garak va boshqa bo‘sh soatlarda bu o‘quvchilar bilan yana qo‘shimcha ishlash kerak deb o‘ylayman.`
  );
}

export function dgTotal(data: ClassData, studentId: number): number | null {
  let total = 0;
  let hasAny = false;
  data.modes.dg.cols.forEach((col) => {
    const val = col.v[studentId];
    if (val != null && !isNaN(val)) {
      total += val;
      hasAny = true;
    }
  });
  return hasAny ? Math.round(total * 1e4) / 1e4 : null;
}

export function getClassName(data: ClassData, lang: 'uz' | 'ru' = 'uz'): string {
  const c = (data.modes[data.mode]?.cls || data.modes.bsb.cls || data.modes.chsb.cls || '').trim();
  if (!c) return lang === 'ru' ? 'Новый класс' : 'Yangi sinf';
  if (lang === 'ru') return c.replace(/\bSinf$/i, 'класс');
  return c;
}

export function getModeStudentCount(data: ClassData, mode: ModeKey): number {
  return (data.lists[mode] || []).length;
}

export function sortClasses(store: ClassesStore): ClassRecord[] {
  return [...store.list].sort((a, b) => {
    const na = getClassName(a.data);
    const nb = getClassName(b.data);
    const pa = parseInt(na, 10) || 999;
    const pb = parseInt(nb, 10) || 999;
    if (pa !== pb) return pa - pb;
    return na.localeCompare(nb, 'uz');
  });
}

export function getAveragePercent(data: ClassData, mode: 'bsb' | 'chsb'): string | null {
  const list = data.lists[mode];
  const mx = getModeMaxTotal(data, mode);
  if (!list.length || mx <= 0) return null;
  let sum = 0;
  list.forEach((s) => {
    sum += getStudentTotal(s, mode, data);
  });
  return fmt1((sum / list.length / mx) * 100);
}

// Sifat tahlili helpers
export function parseSifatNum(s: string | undefined | null): number | null {
  const t = String(s == null ? '' : s)
    .replace(/[%\s]/g, '')
    .replace(',', '.');
  if (t === '') return null;
  const x = parseFloat(t);
  return isFinite(x) && x >= 0 && x <= 100 ? x : NaN;
}

export function sp1(x: number): string {
  return (Math.round(x * 10) / 10).toFixed(1);
}

export function spc(x: number): string {
  return sp1(x).replace('.', ',') + '%';
}

export interface SifatComputed {
  series: { label: string }[];
  classes: { label: string; v: (number | null)[] }[];
  m: 'sifat' | 'ozl';
}

export function computeSifatData(sf: SifatState): SifatComputed {
  const series = sf.cols.map((c, i) => ({
    label: String(c || '').trim() || `${i + 1}-ustun`,
  }));
  const classes = sf.rows
    .filter((r) => String(r.c || '').trim())
    .map((r) => ({
      label: String(r.c || '')
        .trim()
        .replace(/[\s-]*sinf$/i, ''),
      v: sf.cols.map((_, i) => {
        const x = parseSifatNum(r.v[i]);
        return x == null || isNaN(x) ? null : x;
      }),
    }));
  return { series, classes, m: sf.metric === 'ozl' ? 'ozl' : 'sifat' };
}

export function getSifatMetricName(m: 'sifat' | 'ozl'): string {
  return m === 'ozl' ? "O'ZLASHTIRISH" : 'SIFAT SAMARADORLIGI';
}

export function generateSifatAutoNote(sf: SifatState, D: SifatComputed): string {
  if (!D.classes.length || !D.series.length) return '';
  const per = sf.period
    .replace(/^I-/, '1-')
    .replace(/^II-/, '2-')
    .replace(/^III-/, '3-')
    .replace(/^IV-/, '4-');
  const what = D.m === 'ozl' ? "o'zlashtirish" : 'sifat';
  const andJoin = (a: string[]) =>
    a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' va ' + a[a.length - 1];
  const avg = (c: { v: (number | null)[] }) => {
    const a = c.v.filter((x): x is number => x != null);
    return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  };
  const low = D.classes
    .filter((c) => c.v.some((x) => x != null && x < 70))
    .map((c) => c.label);
  const high = D.classes
    .filter((c) => !low.includes(c.label) && (c.v.some((x) => x === 100) || (avg(c) || 0) >= 85))
    .map((c) => c.label);
  const mid = D.classes
    .filter((c) => !low.includes(c.label) && !high.includes(c.label))
    .map((c) => c.label);

  const up: string[] = [];
  const down: string[] = [];
  D.classes.forEach((c) => {
    const a = c.v.filter((x): x is number => x != null);
    if (a.length < 2) return;
    const d = a[a.length - 1] - a[0];
    if (d >= 5) up.push(`${c.label} (+${sp1(d).replace('.', ',')}%)`);
    if (d <= -5) down.push(`${c.label} (${sp1(d).replace('.', ',')}%)`);
  });

  let s = `Monitoring va ${per} yakuniy natijalari tahliliga ko'ra`;
  const parts: string[] = [];
  if (low.length)
    parts.push(
      `${andJoin(low)} ${
        low.length > 1 ? 'sinflarida' : 'sinfida'
      } ${what} ko'rsatkichlarini yanada yaxshilash maqsadida bo'sh o'zlashtiruvchi o'quvchilar bilan individual va qo'shimcha mashg'ulotlarni to'g'ri tashkil etish lozim`
    );
  if (mid.length)
    parts.push(
      `${andJoin(mid)} ${
        mid.length > 1 ? 'sinflarida' : 'sinfida'
      } ko'rsatkichlar yaxshi darajada bo'lib, ularni yanada oshirish uchun mavzular bo'yicha takrorlash va mustahkamlash ishlarini davom ettirish maqsadga muvofiq`
    );
  if (high.length)
    parts.push(
      `${andJoin(high)} ${
        high.length > 1 ? 'sinflarida' : 'sinfida'
      } qayd etilgan yuqori ko'rsatkichlarni barqaror saqlab qolish, shuningdek, ChSB imtihonlariga tizimli tayyorgarlik ko'rish uchun iqtidorli o'quvchilar bilan individual fan olimpiadalari va chuqurlashtirilgan yo'nalishlarda ishlarni yanada faollashtirish zarur`
    );
  s += ', ' + parts.join('. ') + '.';
  if (up.length) s += ` Ijobiy dinamika kuzatildi: ${andJoin(up)}.`;
  if (down.length)
    s += ` Pasayish kuzatilgan ${down.length > 1 ? 'sinflar' : 'sinf'}: ${andJoin(
      down
    )} — sabablarini tahlil qilib, bartaraf etish choralarini ko'rish lozim.`;
  return s;
}

export function createHistoryEntry(
  data: ClassData,
  mode: 'bsb' | 'chsb',
  existingId?: string
): ClassHistoryEntry {
  const cfg = structuredClone(data.modes[mode]);
  const students = structuredClone(data.lists[mode]);
  const mx = getModeMaxTotal(data, mode);
  const n = students.length || 1;
  let sumTotal = 0;
  let passCount = 0;
  let qualCount = 0;

  students.forEach((st) => {
    const t = getStudentTotal(st, mode, data);
    sumTotal += t;
    const p = mx > 0 ? (t / mx) * 100 : 0;
    const gr = getGrade(p, data.th);
    if (gr >= 3) passCount++;
    if (gr >= 4) qualCount++;
  });

  const avgPercent = students.length && mx > 0 ? Math.round(((sumTotal / n) / mx) * 1000) / 10 : 0;
  const ozlPercent = students.length ? Math.round((passCount / students.length) * 100) : 0;
  const sifatPercent = students.length ? Math.round((qualCount / students.length) * 100) : 0;

  const noLabel = (cfg.no || '1').trim();
  const title = `${mode.toUpperCase()} №${noLabel}${cfg.sub ? ` · ${cfg.sub}` : ''}`;

  return {
    id: existingId || `hist-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    mode,
    createdAt: new Date().toISOString(),
    title,
    date: cfg.date,
    sub: cfg.sub || '',
    quarter: cfg.q || '',
    no: noLabel,
    grp: cfg.grp || 'Butun sinf',
    studentCount: students.length,
    maxTotal: mx,
    avgPercent,
    ozlPercent,
    sifatPercent,
    config: cfg,
    students,
  };
}

export function upsertHistoryEntry(
  prev: ClassData,
  mode: 'bsb' | 'chsb'
): { next: ClassData; entry: ClassHistoryEntry; updated: boolean } {
  const next = structuredClone(prev);
  const history = [...(next.history || [])];
  const cfg = next.modes[mode];
  const noNorm = (cfg.no || '1').trim();
  const matchIdx = history.findIndex(
    (h) =>
      h.mode === mode &&
      (h.no || '').trim() === noNorm &&
      (h.sub || '') === (cfg.sub || '') &&
      (h.quarter || '') === (cfg.q || '') &&
      (h.grp || 'Butun sinf') === (cfg.grp || 'Butun sinf')
  );
  const entry = createHistoryEntry(
    next,
    mode,
    matchIdx >= 0 ? history[matchIdx].id : undefined
  );
  if (matchIdx >= 0) {
    history.splice(matchIdx, 1);
  }
  history.unshift(entry);
  next.history = history;
  return { next, entry, updated: matchIdx >= 0 };
}

export function buildClassDataForHistoryEntry(
  base: ClassData,
  entry: ClassHistoryEntry
): ClassData {
  const next = structuredClone(base);
  next.mode = entry.mode;
  if (entry.mode === 'bsb') {
    next.modes.bsb = structuredClone(entry.config) as ClassData['modes']['bsb'];
    next.lists.bsb = structuredClone(entry.students);
  } else {
    next.modes.chsb = structuredClone(entry.config) as ClassData['modes']['chsb'];
    next.lists.chsb = structuredClone(entry.students);
  }
  return next;
}
