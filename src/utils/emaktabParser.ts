import * as XLSX from 'xlsx';
import type { NatijaColumn, NatijaRow } from '../types';

export const isJunkRowText = (s: string): boolean =>
  /[:^\d]|sinf|o.{0,2}qituvchi|tavsiya|ism va familiya|o.?quv yili|^(son|baho|fio|f\.i\.sh\.?|t\/r|№)$/i.test(
    s.trim()
  );

const nz = (x: unknown): string => String(x ?? '').trim().replace(/\s+/g, ' ');

const parseNumeric = (v: unknown): number | null => {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string') {
    const t = v.replace(/[\s\u00a0]/g, '').replace(',', '.');
    if (t !== '' && !isNaN(Number(t))) return parseFloat(t);
  }
  return null;
};

export interface ParsedDiagColumn {
  name: string;
  date: string;
  max: number;
  by: Record<string, number>;
}

export interface ParsedDiagInfo {
  cols: ParsedDiagColumn[];
  cls?: string;
  y1?: number;
  sub?: string;
  teacher?: string;
  q?: string;
}

export interface ParsedRosterResult {
  names: string[];
  diagInfo: ParsedDiagInfo | null;
}

export function parseRosterAndDiagnostika(buffer: ArrayBuffer): ParsedRosterResult {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const a = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  const a2 = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false });

  const best = (r: unknown[]): string =>
    ((r || []).filter((x): x is string => typeof x === 'string' && isNaN(Number(x))).sort(
      (x, y) => y.length - x.length
    )[0] || '');

  const numRows = a.filter((r) => r && /^\d+$/.test(String(r[0] ?? '').trim()));
  const names = (numRows.length ? numRows : a)
    .map(best)
    .map((x) => x.trim().replace(/\s+/g, ' '))
    .filter((x) => x && !isJunkRowText(x));

  const diagInfo = dgParse(a, a2, best);
  return { names, diagInfo };
}

function dgParse(
  a: unknown[][],
  a2: unknown[][],
  best: (r: unknown[]) => string
): ParsedDiagInfo | null {
  const RX = /^\s*(?:(\d)\s*[-–]\s*)?(bsb|chsb)(?![a-z])\s*(?:[-–№#.]\s*)?(\d)?(?!\d)/i;
  const idx: number[] = [];
  a.forEach((r, i) => {
    if (r && /^\d+$/.test(String(r[0] ?? '').trim())) idx.push(i);
  });

  const rows = idx
    .map((i) => ({ n: nz(best(a[i])), r: a[i], r2: (a2 && a2[i]) || [] }))
    .filter((o) => o.n && !isJunkRowText(o.n));

  if (!rows.length) return null;
  const first = idx.find((i) => {
    const n = nz(best(a[i]));
    return n && !isJunkRowText(n);
  });
  if (first == null) return null;

  const heads: Record<number, { k: 'BSB' | 'CHSB'; n: string; ri: number }> = {};
  for (let i = 0; i < first; i++) {
    (a[i] || []).forEach((c, j) => {
      if (heads[j]) return;
      if (typeof c === 'string') {
        const m = c.match(RX);
        if (m) {
          heads[j] = {
            k: m[2].toUpperCase() as 'BSB' | 'CHSB',
            n: m[3] || m[1] || '',
            ri: i,
          };
        }
      }
    });
  }

  const js = Object.keys(heads)
    .map(Number)
    .sort((x, y) => x - y);
  if (!js.length) return null;

  const tot = { BSB: 0, CHSB: 0 };
  const cnt = { BSB: 0, CHSB: 0 };
  const cols: ParsedDiagColumn[] = [];
  js.forEach((j) => tot[heads[j].k]++);

  js.forEach((j) => {
    const h = heads[j];
    const k = h.k;
    cnt[k]++;
    const nb = h.n || (tot[k] > 1 || k === 'BSB' ? String(cnt[k]) : '');
    const getCell = (arr: unknown[][], r: number) => (arr && arr[r] ? arr[r][j] : undefined);

    let dt = getCell(a, h.ri - 1);
    if (typeof dt !== 'string' || !dt.trim()) dt = getCell(a2, h.ri - 1);

    let mx = parseNumeric(getCell(a, h.ri + 1));
    if (mx == null) mx = parseNumeric(getCell(a2, h.ri + 1));

    const by: Record<string, number> = {};
    rows.forEach((o) => {
      let x = parseNumeric(o.r[j]);
      if (x == null) x = parseNumeric(o.r2[j]);
      if (x != null) by[o.n.toLowerCase()] = x;
    });

    cols.push({
      name: nb ? `${k}-${nb}` : k,
      date: typeof dt === 'string' ? dt.trim() : '',
      max: mx && mx > 0 ? mx : 0,
      by,
    });
  });

  const info: ParsedDiagInfo = { cols };
  a.forEach((r) =>
    (r || []).forEach((c) => {
      if (typeof c !== 'string') return;
      let m: RegExpMatchArray | null;
      if ((m = c.match(/^\s*Sinf:\s*(.+?)\s+(\d{4})\s*\/\s*(\d{4})/i))) {
        info.cls = m[1].trim();
        info.y1 = +m[2];
      } else if ((m = c.match(/^\s*Fan:\s*(.+)$/i))) {
        info.sub = m[1].trim();
      } else if ((m = c.match(/FIO:\s*(.+)$/i))) {
        info.teacher = m[1].trim();
      } else if (!info.q && (m = c.match(/^\s*(\d)\s*-?\s*chorak/i))) {
        info.q = `${m[1]}-chorak`;
      }
    })
  );

  return info;
}

export interface ParsedHisobotJournal {
  cls: string;
  sub: string;
  year: string;
  teacher: string;
  q: number;
  bsb: number | null;
  chsb: number | null;
}

export function parseHisobotJournal(buffer: ArrayBuffer): ParsedHisobotJournal {
  const wb = XLSX.read(buffer, { type: 'array' });
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], {
    header: 1,
    defval: '',
    raw: true,
  });

  const num = (v: unknown): number | null => {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (typeof v === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(v)) {
      return parseFloat(v.replace(',', '.'));
    }
    return null;
  };

  const J: ParsedHisobotJournal = {
    cls: '',
    sub: '',
    year: '',
    teacher: '',
    q: 0,
    bsb: null,
    chsb: null,
  };

  for (const r of aoa.slice(0, 8)) {
    const c = String(r[0] || '');
    let m: RegExpMatchArray | null;
    if ((m = c.match(/Sinf:\s*(\S+)\s+(\d{4})\s*\/\s*(\d{4})/))) {
      J.cls = m[1];
      J.year = `${m[2]}-${m[3]}`;
    }
    if ((m = c.match(/^Fan:\s*(.+)/))) J.sub = m[1].trim();
    if ((m = c.match(/FIO:\s*(.+)/))) {
      const w = m[1].trim().split(/\s+/).filter(Boolean);
      if (w.length > 1) {
        const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
        J.teacher = `${w[0][0].toUpperCase()}. ${cap(w[w.length - 1])}`;
      }
    }
  }

  const hr = aoa.findIndex((r) => r.some((c) => String(c).trim() === 'FB'));
  if (hr < 0) {
    throw new Error("eMaktab jurnal fayliga o'xshamaydi (FB ustuni topilmadi)");
  }

  const H = aoa[hr].map((c) => String(c).trim());
  const T = (aoa[hr + 1] || []).map((c) => String(c).trim());
  const MX = aoa[hr + 2] || [];
  const fbC = H.indexOf('FB');
  const finC = H.findIndex((c, j) => j > fbC && /chorak|yarim/i.test(c));
  J.q = finC >= 0 ? Math.min(4, Math.max(1, parseInt(H[finC], 10) || 1)) : 0;
  if (!J.q) throw new Error('Chorak aniqlanmadi');

  const cols: { j: number; kind: 'bsb' | 'chsb' | 'loyiha'; max: number }[] = [];
  T.forEach((t, j) => {
    if (j >= fbC) return;
    const kind = /^(CHSB|ChSB|ЧСБ)/i.test(t)
      ? 'chsb'
      : /^(BSB|БСБ)/i.test(t)
        ? 'bsb'
        : null;
    const maxVal = num(MX[j]);
    if (kind && maxVal != null) cols.push({ j, kind, max: maxVal });
  });

  const bs = cols.filter((c) => c.kind === 'bsb');
  if (bs.length >= 2 && bs[bs.length - 1].max !== bs[0].max) {
    bs[bs.length - 1].kind = 'loyiha';
  }

  const rows: unknown[][] = [];
  for (let i = hr + 3; i < aoa.length; i++) {
    const r = aoa[i];
    if (num(r[0]) == null || !String(r[1] || '').trim()) continue;
    rows.push(r);
  }

  const pct = (kind: 'bsb' | 'chsb'): number | null => {
    const a: number[] = [];
    cols.forEach((c) => {
      if (c.kind !== kind || !c.max) return;
      const v = rows.map((r) => num(r[c.j])).filter((x): x is number => x != null);
      if (v.length) a.push((v.reduce((s, x) => s + x, 0) / v.length / c.max) * 100);
    });
    return a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null;
  };

  J.bsb = pct('bsb');
  J.chsb = pct('chsb');
  if (J.bsb == null && J.chsb == null) throw new Error('BSB/CHSB ballari topilmadi');
  if (!J.cls || !J.sub) throw new Error('Sinf yoki fan nomi topilmadi');
  return J;
}

export interface ParsedNatijalarResult {
  cls: string;
  sub: string;
  quarter: string;
  teacher: string;
  year: string;
  columns: NatijaColumn[];
  rows: NatijaRow[];
}

export function parseNatijalarJournal(buffer: ArrayBuffer): ParsedNatijalarResult {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  let cls = '';
  let sub = '';
  let quarter = '1-chorak';
  let teacher = '';
  let year = '';

  for (const r of aoa.slice(0, 10)) {
    for (const cell of r || []) {
      const c = String(cell || '');
      let m: RegExpMatchArray | null;
      if ((m = c.match(/Sinf:\s*(\S+)\s+(\d{4})\s*\/\s*(\d{4})/i))) {
        cls = m[1].trim();
        year = `${m[2]}-${m[3]}`;
      } else if ((m = c.match(/^Fan:\s*(.+)/i))) {
        sub = m[1].trim();
      } else if ((m = c.match(/FIO:\s*(.+)/i))) {
        teacher = m[1].trim();
      } else if ((m = c.match(/(\d)\s*-?\s*chorak/i))) {
        quarter = `${m[1]}-chorak`;
      }
    }
  }

  // Try structured eMaktab FB format first
  const hr = aoa.findIndex((r) => r.some((c) => String(c).trim() === 'FB'));
  if (hr >= 0) {
    const H = aoa[hr].map((c) => String(c).trim());
    const T = (aoa[hr + 1] || []).map((c) => String(c).trim());
    const MX = aoa[hr + 2] || [];
    const fbC = H.indexOf('FB');
    const finC = H.findIndex((c, j) => j > fbC && /chorak|yarim|yillik/i.test(c));
    if (finC >= 0 && /\d/.test(H[finC])) {
      quarter = `${parseInt(H[finC], 10)}-chorak`;
    }

    const columns: NatijaColumn[] = [];
    const colIndices: { key: string; j: number }[] = [];
    let bsbIdx = 1;
    let chsbIdx = 1;

    T.forEach((t, j) => {
      if (j >= fbC) return;
      const isChsb = /^(CHSB|ChSB|ЧСБ)/i.test(t);
      const isBsb = /^(BSB|БСБ)/i.test(t);
      const maxVal = parseNumeric(MX[j]);
      if (isBsb || isChsb) {
        const key = isChsb ? `chsb${chsbIdx}` : `bsb${bsbIdx}`;
        const label = isChsb ? `CHSB${chsbIdx > 1 ? `-${chsbIdx}` : ''}` : `BSB-${bsbIdx}`;
        if (isChsb) chsbIdx++;
        else bsbIdx++;
        columns.push({ key, label, max: maxVal, kind: isChsb ? 'chsb' : 'bsb' });
        colIndices.push({ key, j });
      }
    });

    const rows: NatijaRow[] = [];
    let uid = 1;
    for (let i = hr + 3; i < aoa.length; i++) {
      const r = aoa[i];
      const numVal = parseNumeric(r[0]);
      const name = nz(r[1]);
      if (numVal == null || !name || isJunkRowText(name)) continue;
      const scores: Record<string, number | string | null> = {};
      colIndices.forEach(({ key, j }) => {
        scores[key] = parseNumeric(r[j]);
      });
      const fb = fbC >= 0 ? parseNumeric(r[fbC]) : null;
      const grade = finC >= 0 ? parseNumeric(r[finC]) : null;
      rows.push({ id: uid++, name, scores, fb, grade });
    }

    if (rows.length > 0) {
      return { cls, sub, quarter, teacher, year, columns, rows };
    }
  }

  // Fallback: generic roster + BSB/CHSB columns via dgParse
  const parsed = parseRosterAndDiagnostika(buffer);
  const columns: NatijaColumn[] =
    parsed.diagInfo?.cols.map((c, idx) => ({
      key: `col${idx}`,
      label: c.name,
      max: c.max || null,
      kind: /chsb/i.test(c.name) ? 'chsb' : 'bsb',
    })) || [
      { key: 'bsb1', label: 'BSB-1', max: 25, kind: 'bsb' },
      { key: 'bsb2', label: 'BSB-2', max: 25, kind: 'bsb' },
      { key: 'chsb', label: 'CHSB', max: 40, kind: 'chsb' },
    ];

  const rows: NatijaRow[] = parsed.names.map((name, idx) => {
    const scores: Record<string, number | string | null> = {};
    if (parsed.diagInfo) {
      parsed.diagInfo.cols.forEach((c, ci) => {
        const val = c.by[name.toLowerCase()];
        if (val != null) scores[`col${ci}`] = val;
      });
    }
    return { id: idx + 1, name, scores, fb: null, grade: null };
  });

  return {
    cls: parsed.diagInfo?.cls || cls,
    sub: parsed.diagInfo?.sub || sub,
    quarter: parsed.diagInfo?.q || quarter,
    teacher: parsed.diagInfo?.teacher || teacher,
    year: parsed.diagInfo?.y1 ? `${parsed.diagInfo.y1}-${parsed.diagInfo.y1 + 1}` : year,
    columns,
    rows,
  };
}
