import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import { DG_PALETTE, SIFAT_COLORS } from '../constants';
import type {
  ClassData,
  HisobotState,
  NatijalarState,
  SifatState,
} from '../types';
import {
  computeChsbData,
  computeSifatData,
  dgTotal,
  fmt1,
  fmtMax,
  generateChsbAutoNote,
  getAcademicYear,
  getGrade,
  getModeMaxTotal,
  getQuestionMax,
  getSifatMetricName,
  getStudentScoreCell,
  getStudentTotal,
  pct,
  sp1,
  spc,
} from './calculations';

const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

function createPdfCanvas(W: number, H: number, scale = 2.5) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * scale);
  cv.height = Math.round(H * scale);
  const ctx = cv.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  return { cv, ctx };
}

function fitCanvasText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  const raw = String(text ?? '');
  if (maxW <= 4 || ctx.measureText(raw).width <= maxW) return raw;
  let lo = 0;
  let hi = raw.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(raw.slice(0, mid) + '…').width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? raw.slice(0, lo) + '…' : '';
}

function snapGridCols(startX: number, rawWidths: number[]) {
  const edges: number[] = [Math.round(startX)];
  let acc = startX;
  rawWidths.forEach((w) => {
    acc += w;
    edges.push(Math.round(acc));
  });
  return {
    colXs: edges.slice(0, -1),
    colWidths: rawWidths.map((_, i) => Math.max(1, edges[i + 1] - edges[i])),
  };
}

interface PdfCellLine {
  text: string;
  font: string;
  color?: string;
}

interface PdfCellOptions {
  text?: string;
  lines?: PdfCellLine[];
  bg?: string;
  borderColor?: string;
  borderWidth?: number;
  align?: 'left' | 'center' | 'right';
  font: string;
  color?: string;
  padX?: number;
}

function drawCenteredCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  tx: number,
  cy: number,
  maxTextW: number,
  font: string,
  color: string
) {
  ctx.font = font;
  ctx.fillStyle = color;
  const fitted = fitCanvasText(ctx, text, maxTextW);
  if (!fitted) return;
  const tm = ctx.measureText(fitted);
  const asc = tm.actualBoundingBoxAscent;
  const desc = tm.actualBoundingBoxDescent;
  if (typeof asc === 'number' && typeof desc === 'number' && (asc !== 0 || desc !== 0)) {
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitted, tx, cy + (asc - desc) / 2);
  } else {
    ctx.textBaseline = 'middle';
    ctx.fillText(fitted, tx, cy);
  }
}

function drawPdfCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: PdfCellOptions
) {
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    ctx.fillRect(x, y, w, h);
  }

  const padX = opts.padX ?? 4;
  const align = opts.align ?? 'center';
  const maxTextW = Math.max(2, w - padX * 2);
  const tx = align === 'left' ? x + padX : align === 'right' ? x + w - padX : x + w / 2;

  ctx.textAlign = align;

  if (opts.lines && opts.lines.length > 0) {
    const n = opts.lines.length;
    const lineStep = Math.min((h - 4) / Math.max(1, n), Math.max(9.5, h * 0.43));
    const startY = y + h / 2 - ((n - 1) * lineStep) / 2;
    opts.lines.forEach((ln, idx) => {
      drawCenteredCanvasText(
        ctx,
        ln.text,
        tx,
        startY + idx * lineStep,
        maxTextW,
        ln.font,
        ln.color ?? opts.color ?? '#000000'
      );
    });
  } else if (opts.text) {
    drawCenteredCanvasText(
      ctx,
      opts.text,
      tx,
      y + h / 2,
      maxTextW,
      opts.font,
      opts.color ?? '#000000'
    );
  }

  if (opts.borderWidth !== 0) {
    ctx.strokeStyle = opts.borderColor ?? '#1e293b';
    ctx.lineWidth = opts.borderWidth ?? 0.7;
    ctx.strokeRect(x, y, w, h);
  }
}

function loadSvgImage(svgStr: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function triggerDownload(data: Uint8Array | BlobPart, filename: string, mime: string) {
  const blob = new Blob([data as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

const sanitizeFile = (name: string) => name.replace(/[\\/:*?"<>|\s]+/g, '_');

export async function exportBsbOrChsbExcel(data: ClassData, mode: 'bsb' | 'chsb', kind: 'jadval' | 'tahlil') {
  const m = data.modes[mode];
  const N = m.n;
  const mx = getModeMaxTotal(data, mode);
  const stu = data.lists[mode];
  if (!stu.length) throw new Error("Avval o'quvchilar ro'yxatini qo'shing");
  if (mx <= 0) throw new Error('Maksimal ball 0 dan katta bo‘lishi kerak');

  const L = mode.toUpperCase();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(L);
  const FN = 'Times New Roman';
  const bd: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
  const BR = { top: bd, left: bd, bottom: bd, right: bd };
  const ctr: Partial<ExcelJS.Alignment> = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const col = (i: number) => ws.getColumn(i).letter;
  const fill = (a: string): ExcelJS.Fill => ({
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: a },
  });

  const cls = (m.cls || '').replace(/[\s-]*sinf/i, '').trim();
  const grp = m.grp && m.grp !== 'Butun sinf' ? ` (${m.grp})` : '';
  const y0 = getAcademicYear(m.date);
  const LAST = kind === 'tahlil' ? 2 * N + 4 : N + 4;

  const top = (r: number, txt: string, h?: 'left' | 'center' | 'right', f?: Partial<ExcelJS.Font>) => {
    ws.mergeCells(r, 1, r, LAST);
    const c = ws.getCell(r, 1);
    c.value = txt;
    c.font = Object.assign({ name: FN, size: 12 }, f || {});
    c.alignment = { horizontal: h || 'center', vertical: 'middle' };
  };

  top(1, `Sana: ${m.date}`, 'right', { italic: true });
  top(2, `${data.school || ''} - ${m.q} - ${L} №${m.no} bo'yicha tahlil (${y0}-${y0 + 1} o'quv yili)`, 'center', {
    bold: true,
  });
  ws.getRow(2).height = 22;
  top(3, `${cls ? `${cls} sinf ` : ''}${m.sub ? `${m.sub} fani` : ''}${grp}`.trim(), 'center', {
    bold: true,
  });

  if (kind === 'jadval') {
    const H = 6;
    const heads = [
      '№',
      "O'quvchi ismi sharifi",
      ...Array.from({ length: N }, (_, i) => {
        const lvTag = mode === 'chsb' ? `${data.modes.chsb.lv[i] || 'B'}, ` : '';
        return `${i + 1}-savol\n(${lvTag}${getQuestionMax(data, mode, i)} ball)`;
      }),
      'Jami ball',
      'Foiz (%)',
    ];
    heads.forEach((t, i) => {
      const c = ws.getCell(H, i + 1);
      c.value = t;
      c.font = { name: FN, size: 12, bold: true };
      c.alignment = ctr;
      c.border = BR;
      c.fill = fill('FFDDE6F5');
    });
    ws.getRow(H).height = 40;

    const f = H + 1;
    const colT = Array(N).fill(0);
    let sumT = 0;

    stu.forEach((s, k) => {
      const r = f + k;
      const t = getStudentTotal(s, mode, data);
      sumT += t;
      const vals: (string | number)[] = [k + 1, s.name];
      for (let i = 0; i < N; i++) {
        const v = getStudentScoreCell(s, mode, i, data) || 0;
        colT[i] += v;
        vals.push(v);
      }
      vals.forEach((v, i) => {
        ws.getCell(r, i + 1).value = v;
      });
      ws.getCell(r, N + 3).value = {
        formula: `SUM(${col(3)}${r}:${col(N + 2)}${r})`,
        result: t,
      };
      const pc = ws.getCell(r, N + 4);
      pc.value = { formula: `${col(N + 3)}${r}/${mx}`, result: t / mx };
      pc.numFmt = '0.0%';

      for (let i = 1; i <= LAST; i++) {
        const c = ws.getCell(r, i);
        c.font = { name: FN, size: 12 };
        c.border = BR;
        c.alignment = i === 2 ? { horizontal: 'left', vertical: 'middle' } : ctr;
      }
      ws.getRow(r).height = 24;
    });

    const n = Math.max(stu.length, 1);
    const l = f + stu.length - 1;
    const foot = (
      r: number,
      label: string,
      vals: number[],
      fmts: string[],
      bg: string,
      fc: string
    ) => {
      ws.mergeCells(r, 1, r, 2);
      ws.getCell(r, 1).value = label;
      vals.forEach((v, i) => {
        const c = ws.getCell(r, i + 3);
        c.value = v;
        c.numFmt = fmts[i];
      });
      for (let i = 1; i <= LAST; i++) {
        const c = ws.getCell(r, i);
        c.font = { name: FN, size: 12, bold: true, color: { argb: fc } };
        c.border = BR;
        c.fill = fill(bg);
        c.alignment = i <= 2 ? { horizontal: 'right', vertical: 'middle' } : ctr;
      }
      ws.getRow(r).height = 28;
    };

    const avgs = colT.map((x) => x / n);
    const avgT = sumT / n;
    foot(
      l + 1,
      "O'zlashtirish foizi (%):",
      [...avgs.map((a, i) => a / getQuestionMax(data, mode, i)), avgT / mx, avgT / mx].map(
        (x) => Math.round(x * 1e6) / 1e6
      ),
      Array(N + 2).fill('0%'),
      'FFEAF3FC',
      'FF0000FF'
    );
    foot(
      l + 2,
      "O'rtacha ko'rsatkich (ball):",
      [...avgs, avgT, avgT / mx],
      [...Array(N + 1).fill('0.0'), '0.0%'],
      'FFE8F5E9',
      'FF000000'
    );

    [
      ['O‘IBDO‘: ', data.sig[0]],
      ['Metodbirlashma rahbari: ', data.sig[1]],
      ['Fan o‘qituvchisi: ', data.sig[2]],
    ].forEach((t, i) => {
      ws.getCell(l + 4 + i, 1).value = {
        richText: [
          { text: t[0], font: { name: FN, size: 12, bold: true } },
          { text: t[1] || '', font: { name: FN, size: 12 } },
        ],
      };
    });

    ws.getColumn(1).width = 5;
    ws.getColumn(2).width = 34;
    for (let i = 3; i <= N + 2; i++) ws.getColumn(i).width = 14;
    ws.getColumn(N + 3).width = 12;
    ws.getColumn(N + 4).width = 12;
  } else {
    // Tahlil sheet with question percentages
    const J = N + 3;
    const P0 = N + 4;
    const stCell = (
      r: number,
      c: number,
      v: ExcelJS.CellValue | undefined,
      opts?: { bold?: boolean; nf?: string; rot?: boolean; left?: boolean; bg?: string }
    ) => {
      const cell = ws.getCell(r, c);
      if (v !== undefined) cell.value = v;
      cell.font = { name: FN, size: 10, bold: opts?.bold };
      cell.border = BR;
      cell.alignment = opts?.rot
        ? { horizontal: 'center', vertical: 'middle', textRotation: 90 }
        : opts?.left
          ? { horizontal: 'left', vertical: 'middle' }
          : ctr;
      if (opts?.bg) cell.fill = fill(opts.bg);
      if (opts?.nf) cell.numFmt = opts.nf;
    };

    ws.mergeCells(4, 1, 5, 1);
    stCell(4, 1, '№', { bold: true, bg: 'FFDDE6F5' });
    ws.mergeCells(4, 2, 5, 2);
    stCell(4, 2, 'FIO', { bold: true, bg: 'FFDDE6F5' });
    for (let i = 0; i < N; i++) {
      stCell(4, 3 + i, `${i + 1}-savol`, { bold: true, rot: true, bg: 'FFDDE6F5' });
      stCell(4, P0 + i, `${i + 1}-savol (%)`, { bold: true, rot: true, bg: 'FFDDE6F5' });
      stCell(5, 3 + i, getQuestionMax(data, mode, i), { bold: true, bg: 'FFF3F4F6' });
    }
    stCell(4, J, 'Jami', { bold: true, rot: true, bg: 'FFDDE6F5' });
    stCell(5, J, { formula: `SUM(${col(3)}5:${col(N + 2)}5)`, result: mx }, { bold: true, bg: 'FFF3F4F6' });
    ws.mergeCells(5, P0, 5, P0 + N - 1);
    stCell(5, P0, "Savollar bo'yicha o'zlashtirish (%)", { bold: true, bg: 'FFF3F4F6' });
    stCell(4, LAST, '%', { bold: true, rot: true, bg: 'FFDDE6F5' });
    stCell(5, LAST, 'Umumiy', { bold: true, bg: 'FFF3F4F6' });
    ws.getRow(4).height = 48;

    const f = 6;
    stu.forEach((s, k) => {
      const r = f + k;
      const t = getStudentTotal(s, mode, data);
      stCell(r, 1, k + 1);
      stCell(r, 2, s.name, { left: true });
      for (let i = 0; i < N; i++) {
        const v = getStudentScoreCell(s, mode, i, data) || 0;
        const cLetter = col(3 + i);
        stCell(r, 3 + i, v);
        stCell(r, P0 + i, { formula: `${cLetter}${r}/${cLetter}$5`, result: v / getQuestionMax(data, mode, i) }, { nf: '0%' });
      }
      stCell(r, J, { formula: `SUM(${col(3)}${r}:${col(N + 2)}${r})`, result: t }, { bold: true });
      stCell(r, LAST, { formula: `${col(J)}${r}/${col(J)}$5`, result: t / mx }, { nf: '0%', bold: true });
      ws.getRow(r).height = 20;
    });

    ws.getColumn(1).width = 5;
    ws.getColumn(2).width = 30;
    for (let i = 3; i <= LAST; i++) ws.getColumn(i).width = 8;
  }

  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  const buf = new Uint8Array(await wb.xlsx.writeBuffer());
  const filename = sanitizeFile(`${L}_${kind}_${m.cls || 'sinf'}_${m.sub || 'fan'}.xlsx`);
  triggerDownload(
    buf,
    filename,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export async function exportBsbPdf(data: ClassData, kind: 'j' | 't') {
  const m = data.modes.bsb;
  const N = m.n;
  const mx = getModeMaxTotal(data, 'bsb');
  const stu = data.lists.bsb;
  if (!stu.length) throw new Error("Avval o'quvchilar ro'yxatini qo'shing");
  if (mx <= 0) throw new Error("Maksimal ball 0 bo'lib qolgan");

  const n = Math.max(stu.length, 1);
  const rows = stu.map((s, idx) => ({
    idx,
    s,
    v: Array.from({ length: N }, (_, i) => getStudentScoreCell(s, 'bsb', i, data) || 0),
    t: getStudentTotal(s, 'bsb', data),
  }));
  const colT = Array(N).fill(0);
  rows.forEach((r) => r.v.forEach((v, i) => (colT[i] += v)));
  const avgs = colT.map((x) => x / n);
  const avgT = rows.reduce((a, r) => a + r.t, 0) / n;
  const q = (a: number, i: number) => {
    const qm = getQuestionMax(data, 'bsb', i);
    return qm ? a / qm : 0;
  };
  const p0 = (x: number) => Math.round(x * 100 + 1e-7) + '%';
  const p1 = (x: number) => (Math.round(x * 1000 + 1e-7) / 10).toFixed(1) + '%';

  const y0 = getAcademicYear(m.date);
  const cls = (m.cls || '').replace(/[\s-]*sinf/i, '').trim();
  const grp = m.grp && m.grp !== 'Butun sinf' ? ` (${m.grp})` : '';
  const dts = (m.date || '').split('-').reverse().join('.');
  const J = kind === 'j';

  const W = 1280;
  const H = 905;
  const MX = 20;
  const MY = 16;
  const CW = W - MX * 2;
  const FF = "Arial, 'Segoe UI', Helvetica, sans-serif";
  const font = (sz: number, opts?: { bold?: boolean; italic?: boolean }) =>
    `${opts?.italic ? 'italic ' : ''}${opts?.bold ? '700 ' : ''}${sz}px ${FF}`;

  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const { cv, ctx } = createPdfCanvas(W, H, 2.5);

  let y = MY;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = font(11.5, { italic: true });
  ctx.fillText(`Sana: ${dts}`, W - MX, y);
  y += 15;

  ctx.textAlign = 'center';
  ctx.font = font(16, { bold: true });
  ctx.fillText(
    `${data.school || ''} - ${m.q} - BSB №${m.no} bo‘yicha tahlil (${y0}-${y0 + 1} o‘quv yili)`,
    W / 2,
    y
  );
  y += 21;

  ctx.font = font(14, { bold: true });
  ctx.fillText(
    `${cls ? `${cls} sinf ` : ''}${m.sub ? `${m.sub} fani` : ''}${grp}`.trim(),
    W / 2,
    y
  );
  y += 22;

  const sigLines = [
    ['O‘IBDO‘: ', data.sig[0] || ''],
    ['Metodbirlashma rahbari: ', data.sig[1] || ''],
    ['Fan o‘qituvchisi: ', data.sig[2] || ''],
  ];
  const sigH = 54;
  const rkRowH = J ? 0 : Math.max(13, Math.min(18, Math.floor(185 / (N + 1))));
  const rkH = J ? 0 : (N + 1) * rkRowH;
  const bottomH = (J ? sigH : Math.max(sigH, rkH)) + 12;

  const headH = J ? 38 : 54;
  const totalBodyRows = rows.length + 2;
  const availRowsH = Math.max(140, H - MY - y - headH - bottomH);
  const rowH = Math.max(12, Math.min(25, Math.floor(availRowsH / totalBodyRows)));
  const fs = Math.max(8.0, Math.min(11.8, rowH * 0.56));
  const headFs = Math.max(8.2, Math.min(10.8, fs));
  const hdrBorder = '#475569';

  if (J) {
    const noW = 36;
    const fioW = Math.max(210, Math.min(275, Math.round(CW * 0.22)));
    const jamiW = 78;
    const foizW = 78;
    const qW = (CW - noW - fioW - jamiW - foizW) / Math.max(1, N);
    const { colXs, colWidths } = snapGridCols(MX, [noW, fioW, ...Array(N).fill(qW), jamiW, foizW]);
    const labelW = colWidths[0] + colWidths[1];

    const headers = [
      [{ text: '№', font: font(headFs, { bold: true }), color: '#ffffff' }],
      [{ text: 'O‘QUVCHI FIO', font: font(headFs, { bold: true }), color: '#ffffff' }],
      ...Array.from({ length: N }, (_, i) => [
        { text: `${i + 1}-SAVOL`, font: font(headFs, { bold: true }), color: '#ffffff' },
        {
          text: `(${fmtMax(getQuestionMax(data, 'bsb', i))} ball)`,
          font: font(Math.max(7.2, headFs - 1.2)),
          color: '#e2e8f0',
        },
      ]),
      [{ text: 'JAMI BALL', font: font(headFs, { bold: true }), color: '#ffffff' }],
      [{ text: 'FOIZ (%)', font: font(headFs, { bold: true }), color: '#ffffff' }],
    ];
    headers.forEach((lines, ci) => {
      drawPdfCell(ctx, colXs[ci], y, colWidths[ci], headH, {
        lines,
        bg: '#1f2a4d',
        borderColor: hdrBorder,
        font: font(headFs, { bold: true }),
        color: '#ffffff',
      });
    });
    y += headH;

    rows.forEach((r, idx) => {
      const bg = idx % 2 ? '#f8fafc' : '#ffffff';
      const vals = [
        String(r.idx + 1),
        r.s.name,
        ...r.v.map((v) => fmtMax(v)),
        fmtMax(r.t),
        p1(r.t / mx),
      ];
      vals.forEach((txt, ci) => {
        drawPdfCell(ctx, colXs[ci], y, colWidths[ci], rowH, {
          text: txt,
          bg,
          align: ci === 1 ? 'left' : 'center',
          font: font(fs, { bold: ci === 2 + N }),
          color: '#0f172a',
          padX: ci === 1 ? 6 : 3,
        });
      });
      y += rowH;
    });

    const f1Vals = [...avgs.map((a, i) => p0(q(a, i))), p0(avgT / mx), p0(avgT / mx)];
    drawPdfCell(ctx, colXs[0], y, labelW, rowH, {
      text: 'O‘zlashtirish foizi (%):',
      bg: '#f1f5f9',
      align: 'right',
      font: font(fs, { bold: true }),
      color: '#0f172a',
      padX: 8,
    });
    f1Vals.forEach((txt, i) => {
      const ci = i + 2;
      drawPdfCell(ctx, colXs[ci], y, colWidths[ci], rowH, {
        text: txt,
        bg: '#f1f5f9',
        font: font(fs, { bold: true }),
        color: '#0f172a',
      });
    });
    y += rowH;

    const f2Vals = [...avgs.map((a) => fmt1(a)), fmt1(avgT), p1(avgT / mx)];
    drawPdfCell(ctx, colXs[0], y, labelW, rowH, {
      text: 'O‘rtacha ko‘rsatkich (ball):',
      bg: '#f1f5f9',
      align: 'right',
      font: font(fs, { bold: true }),
      color: '#0f172a',
      padX: 8,
    });
    f2Vals.forEach((txt, i) => {
      const ci = i + 2;
      drawPdfCell(ctx, colXs[ci], y, colWidths[ci], rowH, {
        text: txt,
        bg: '#f1f5f9',
        font: font(fs, { bold: true }),
        color: '#0f172a',
      });
    });
    y += rowH;
  } else {
    const noW = 30;
    const fioW = Math.max(175, Math.min(230, Math.round(CW * 0.19)));
    const jamiW = 52;
    const pctW = 54;
    const cellW = (CW - noW - fioW - jamiW - pctW) / Math.max(1, 2 * N);
    const { colXs, colWidths } = snapGridCols(MX, [
      noW,
      fioW,
      ...Array(N).fill(cellW),
      jamiW,
      ...Array(N).fill(cellW),
      pctW,
    ]);

    const h1 = 20;
    const h2 = 17;
    const h3 = 17;

    drawPdfCell(ctx, colXs[0], y, colWidths[0], headH, {
      text: '№',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });
    drawPdfCell(ctx, colXs[1], y, colWidths[1], headH, {
      text: 'FIO',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });

    const jamiIdx = 2 + N;
    const pctStartIdx = jamiIdx + 1;
    const lastIdx = pctStartIdx + N;
    const ptsSpanW = colXs[jamiIdx] - colXs[2];
    const pctSpanW = colXs[lastIdx] - colXs[pctStartIdx];

    drawPdfCell(ctx, colXs[2], y, ptsSpanW, h1, {
      text: 'SAVOLLAR BO‘YICHA BALL',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });
    drawPdfCell(ctx, colXs[jamiIdx], y, colWidths[jamiIdx], h1 + h2, {
      text: 'JAMI',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });
    drawPdfCell(ctx, colXs[pctStartIdx], y, pctSpanW, h1, {
      text: 'SAVOLLAR BO‘YICHA O‘ZLASHTIRISH (%)',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });
    drawPdfCell(ctx, colXs[lastIdx], y, colWidths[lastIdx], h1 + h2, {
      text: '%',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });

    for (let i = 0; i < N; i++) {
      drawPdfCell(ctx, colXs[2 + i], y + h1, colWidths[2 + i], h2, {
        text: String(i + 1),
        bg: '#1f2a4d',
        borderColor: hdrBorder,
        font: font(headFs, { bold: true }),
        color: '#ffffff',
      });
      drawPdfCell(ctx, colXs[pctStartIdx + i], y + h1, colWidths[pctStartIdx + i], h2, {
        text: String(i + 1),
        bg: '#1f2a4d',
        borderColor: hdrBorder,
        font: font(headFs, { bold: true }),
        color: '#ffffff',
      });
      drawPdfCell(ctx, colXs[2 + i], y + h1 + h2, colWidths[2 + i], h3, {
        text: fmtMax(getQuestionMax(data, 'bsb', i)),
        bg: '#1f2a4d',
        borderColor: hdrBorder,
        font: font(headFs, { bold: true }),
        color: '#e2e8f0',
      });
      drawPdfCell(ctx, colXs[pctStartIdx + i], y + h1 + h2, colWidths[pctStartIdx + i], h3, {
        text: '',
        bg: '#1f2a4d',
        borderColor: hdrBorder,
        font: font(headFs, { bold: true }),
        color: '#ffffff',
      });
    }
    drawPdfCell(ctx, colXs[jamiIdx], y + h1 + h2, colWidths[jamiIdx], h3, {
      text: fmtMax(mx),
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#e2e8f0',
    });
    drawPdfCell(ctx, colXs[lastIdx], y + h1 + h2, colWidths[lastIdx], h3, {
      text: 'UMUMIY',
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(Math.max(7.0, headFs - 1), { bold: true }),
      color: '#ffffff',
    });
    y += headH;

    rows.forEach((r, idx) => {
      const bg = idx % 2 ? '#f8fafc' : '#ffffff';
      const vals = [
        String(r.idx + 1),
        r.s.name,
        ...r.v.map((v) => fmtMax(v)),
        fmtMax(r.t),
        ...r.v.map((v, i) => p0(q(v, i))),
        p0(r.t / mx),
      ];
      vals.forEach((txt, ci) => {
        drawPdfCell(ctx, colXs[ci], y, colWidths[ci], rowH, {
          text: txt,
          bg,
          align: ci === 1 ? 'left' : 'center',
          font: font(fs, { bold: ci === jamiIdx || ci === lastIdx }),
          color: '#0f172a',
          padX: ci === 1 ? 6 : 2,
        });
      });
      y += rowH;
    });

    const leftSpanW = colXs[pctStartIdx] - colXs[0];
    drawPdfCell(ctx, colXs[0], y, leftSpanW, rowH, {
      text: '',
      bg: '#ffffff',
      font: font(fs),
    });
    avgs.forEach((a, i) => {
      const ci = pctStartIdx + i;
      drawPdfCell(ctx, colXs[ci], y, colWidths[ci], rowH, {
        text: p0(q(a, i)),
        bg: '#f1f5f9',
        font: font(fs, { bold: true }),
        color: '#0f172a',
      });
    });
    drawPdfCell(ctx, colXs[lastIdx], y, colWidths[lastIdx], rowH, {
      text: '',
      bg: '#ffffff',
      font: font(fs),
    });
    y += rowH;

    drawPdfCell(ctx, colXs[0], y, leftSpanW, rowH, {
      text: 'O‘rtacha ko‘rsatkich',
      bg: '#f1f5f9',
      align: 'right',
      font: font(fs, { bold: true }),
      color: '#0f172a',
      padX: 8,
    });
    drawPdfCell(ctx, colXs[pctStartIdx], y, pctSpanW + colWidths[lastIdx], rowH, {
      text: p0(avgT / mx),
      bg: '#f1f5f9',
      font: font(fs, { bold: true }),
      color: '#0f172a',
    });
    y += rowH;
  }

  const botY = y + 10;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  sigLines.forEach(([label, val], i) => {
    const sy = botY + i * 18;
    ctx.font = font(11.5, { bold: true });
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, MX, sy);
    const lw = ctx.measureText(label).width;
    ctx.font = font(11.5);
    ctx.fillText(val, MX + lw, sy);
  });

  if (!J) {
    const rank = avgs.map((a, i) => ({ i, v: q(a, i) })).sort((a, b) => a.v - b.v || a.i - b.i);
    const rkW = 280;
    const rkX = W - MX - rkW;
    const rkCols = [34, 126, 120];
    const rkFs = Math.max(7.8, Math.min(10, rkRowH * 0.6));
    let ry = botY;
    ['№', 'SAVOL', 'O‘ZLASHTIRISH'].forEach((h, ci) => {
      const rx = rkX + rkCols.slice(0, ci).reduce((a, b) => a + b, 0);
      drawPdfCell(ctx, rx, ry, rkCols[ci], rkRowH, {
        text: h,
        bg: '#1f2a4d',
        borderColor: hdrBorder,
        font: font(rkFs, { bold: true }),
        color: '#ffffff',
      });
    });
    ry += rkRowH;
    rank.forEach((o, k) => {
      const tt = N > 1 ? k / (N - 1) : 0;
      const R = Math.round(255 * (1 - tt));
      const G = Math.round(255 * tt);
      const bg = `rgb(${(R + 255) >> 1},${(G + 255) >> 1},128)`;
      [String(k + 1), `${o.i + 1}-savol`, p0(o.v)].forEach((txt, ci) => {
        const rx = rkX + rkCols.slice(0, ci).reduce((a, b) => a + b, 0);
        drawPdfCell(ctx, rx, ry, rkCols[ci], rkRowH, {
          text: txt,
          bg,
          font: font(rkFs),
          color: '#0f172a',
        });
      });
      ry += rkRowH;
    });
  }

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 297, 210);
  const buf = new Uint8Array(pdf.output('arraybuffer'));
  const filename = sanitizeFile(
    `BSB${J ? '' : '_tahlil'}_${m.cls || 'sinf'}_${m.sub || 'fan'}.pdf`
  );
  triggerDownload(buf, filename, 'application/pdf');
}

export async function exportChsbPdf(data: ClassData) {
  const d = computeChsbData(data);
  if (!d.rows.length) throw new Error("Avval o'quvchilar ro'yxatini qo'shing");
  if (d.mx <= 0) throw new Error("Maksimal ball 0 bo'lib qolgan");

  const m = data.modes.chsb;
  const note = (m.note || '').trim() || generateChsbAutoNote(data);
  const y0 = getAcademicYear(m.date);
  const cls = (m.cls || '').replace(/[\s-]*sinf/i, '').trim();
  const grp = m.grp && m.grp !== 'Butun sinf' ? ` (${m.grp})` : '';

  const n = d.rows.length;
  const gc: Record<5 | 4 | 3 | 2, number> = { 5: 0, 4: 0, 3: 0, 2: 0 };
  d.rows.forEach((r) => gc[getGrade((r.t / d.mx) * 100, data.th)]++);

  const isPointsMode = m.scoreInput === 'points';
  const totalQs = d.lv.reduce((acc, [k]) => acc + d.idx[k].length, 0);
  const totalCols = 2 + totalQs + d.lv.length * 2 + 2;

  const W = 1280;
  const H = 905;
  const MX = 18;
  const MY = 15;
  const CW = W - MX * 2;
  const FF = "Arial, 'Segoe UI', Helvetica, sans-serif";
  const font = (sz: number, opts?: { bold?: boolean; italic?: boolean }) =>
    `${opts?.italic ? 'italic ' : ''}${opts?.bold ? '700 ' : ''}${sz}px ${FF}`;

  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const { cv, ctx } = createPdfCanvas(W, H, 2.5);

  let y = MY;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.font = font(15.5, { bold: true });
  ctx.fillText(
    `${data.school || ''} ${m.q} CHSB bo‘yicha tahlil (${y0}-${y0 + 1} o‘quv yili)`.trim(),
    W / 2,
    y
  );
  y += 20;

  ctx.font = font(13.5, { bold: true });
  ctx.fillText(
    `${cls ? `${cls} sinfi ` : ''}${m.sub ? `${m.sub} fani` : ''}${grp}`.trim(),
    W / 2,
    y
  );
  y += 20;

  const sigW = 265;
  const noteGap = 20;
  const noteW = CW - sigW - noteGap;
  let noteFs = 10.8;
  ctx.font = font(noteFs);
  let noteLines = sfWrap(ctx, note, noteW);
  if (noteLines.length > 5) {
    noteFs = 9.5;
    ctx.font = font(noteFs);
    noteLines = sfWrap(ctx, note, noteW);
  }
  const noteLineH = Math.round(noteFs * 1.32);
  const sigLines = [
    ['O‘.I.B.D.O‘.: ', data.sig[0] || ''],
    ['Metodbirlashma rahbari: ', data.sig[1] || ''],
    ['O‘qituvchi: ', data.sig[2] || ''],
  ];
  const sigH = sigLines.length * 16;
  const noteH = noteLines.length * noteLineH;
  const bottomH = Math.max(sigH, noteH) + 12;

  const h1 = 22;
  const h2 = 28;
  const headH = h1 + h2;
  const totalBodyRows = n + 2;
  const availRowsH = Math.max(140, H - MY - y - headH - bottomH);
  const rowH = Math.max(11.5, Math.min(24, Math.floor(availRowsH / totalBodyRows)));
  const fs = Math.max(7.6, Math.min(11.4, rowH * 0.56));
  const headFs = Math.max(7.8, Math.min(10.5, fs));
  const hdrBorder = '#475569';

  const noW = 28;
  const fioW = totalCols <= 22 ? 195 : totalCols <= 26 ? 178 : 162;
  const jamiW = 46;
  const pctW = 40;
  const remW = CW - noW - fioW - jamiW - pctW;

  const colWeights: number[] = [];
  d.lv.forEach(([k]) => {
    d.idx[k].forEach(() => colWeights.push(1.0));
    colWeights.push(1.25);
    colWeights.push(1.2);
  });
  const sumWeights = Math.max(1, colWeights.reduce((a, b) => a + b, 0));
  const midWidths = colWeights.map((w) => (remW * w) / sumWeights);
  const { colXs, colWidths } = snapGridCols(MX, [noW, fioW, ...midWidths, jamiW, pctW]);

  drawPdfCell(ctx, colXs[0], y, colWidths[0], headH, {
    text: '№',
    bg: '#1f2a4d',
    borderColor: hdrBorder,
    font: font(headFs, { bold: true }),
    color: '#ffffff',
  });
  drawPdfCell(ctx, colXs[1], y, colWidths[1], headH, {
    text: 'FIO',
    bg: '#1f2a4d',
    borderColor: hdrBorder,
    font: font(headFs, { bold: true }),
    color: '#ffffff',
  });

  let curCol = 2;
  d.lv.forEach(([k, name]) => {
    const spanCount = d.idx[k].length + 2;
    const spanW = colWidths.slice(curCol, curCol + spanCount).reduce((a, b) => a + b, 0);
    drawPdfCell(ctx, colXs[curCol], y, spanW, h1, {
      text: name.toUpperCase(),
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });

    d.idx[k].forEach((qi) => {
      drawPdfCell(ctx, colXs[curCol], y + h1, colWidths[curCol], h2, {
        lines: [
          { text: String(qi + 1), font: font(headFs, { bold: true }), color: '#0f172a' },
          {
            text: `${fmtMax(getQuestionMax(data, 'chsb', qi))}b`,
            font: font(Math.max(7.0, headFs - 1.5)),
            color: '#475569',
          },
        ],
        bg: '#eef2f7',
        font: font(headFs, { bold: true }),
        padX: 1,
      });
      curCol++;
    });

    drawPdfCell(ctx, colXs[curCol], y + h1, colWidths[curCol], h2, {
      lines: [
        { text: 'Ball', font: font(headFs, { bold: true }), color: '#0f172a' },
        {
          text: fmtMax(d.mxL[k]),
          font: font(Math.max(7.0, headFs - 1.5)),
          color: '#475569',
        },
      ],
      bg: '#eef2f7',
      font: font(headFs, { bold: true }),
      padX: 1,
    });
    curCol++;

    drawPdfCell(ctx, colXs[curCol], y + h1, colWidths[curCol], h2, {
      text: '%',
      bg: '#eef2f7',
      font: font(headFs, { bold: true }),
      color: '#0f172a',
      padX: 1,
    });
    curCol++;
  });

  drawPdfCell(ctx, colXs[curCol], y, colWidths[curCol], headH, {
    lines: [
      { text: 'JAMI', font: font(headFs, { bold: true }), color: '#ffffff' },
      { text: `${fmtMax(d.mx)}b`, font: font(Math.max(7.2, headFs - 1.2)), color: '#e2e8f0' },
    ],
    bg: '#1f2a4d',
    borderColor: hdrBorder,
    font: font(headFs, { bold: true }),
    color: '#ffffff',
    padX: 2,
  });
  drawPdfCell(ctx, colXs[curCol + 1], y, colWidths[curCol + 1], headH, {
    text: '%',
    bg: '#1f2a4d',
    borderColor: hdrBorder,
    font: font(headFs, { bold: true }),
    color: '#ffffff',
  });
  y += headH;

  d.rows.forEach((r, idx) => {
    const bg = idx % 2 ? '#f8fafc' : '#ffffff';
    drawPdfCell(ctx, colXs[0], y, colWidths[0], rowH, {
      text: String(idx + 1),
      bg,
      font: font(fs),
      color: '#0f172a',
      padX: 2,
    });
    drawPdfCell(ctx, colXs[1], y, colWidths[1], rowH, {
      text: r.s.name,
      bg,
      align: 'left',
      font: font(fs),
      color: '#0f172a',
      padX: 6,
    });

    let c = 2;
    d.lv.forEach(([k]) => {
      d.idx[k].forEach((qi) => {
        let txt = '';
        if (isPointsMode) {
          const val = getStudentScoreCell(r.s, 'chsb', qi, data) || 0;
          txt = val > 0 ? fmtMax(val) : '';
        } else {
          txt = (r.s.sc.chsb || [])[qi] === 1 ? '✓' : '';
        }
        drawPdfCell(ctx, colXs[c], y, colWidths[c], rowH, {
          text: txt,
          bg,
          font: font(fs),
          color: '#0f172a',
          padX: 1,
        });
        c++;
      });
      drawPdfCell(ctx, colXs[c], y, colWidths[c], rowH, {
        text: fmt1(r.b[k]),
        bg,
        font: font(fs, { bold: true }),
        color: '#0f172a',
        padX: 1,
      });
      c++;
      drawPdfCell(ctx, colXs[c], y, colWidths[c], rowH, {
        text: pct(d.mxL[k] ? r.b[k] / d.mxL[k] : 0),
        bg,
        font: font(fs),
        color: '#0f172a',
        padX: 1,
      });
      c++;
    });

    drawPdfCell(ctx, colXs[c], y, colWidths[c], rowH, {
      text: fmt1(r.t),
      bg,
      font: font(fs, { bold: true }),
      color: '#0f172a',
      padX: 2,
    });
    drawPdfCell(ctx, colXs[c + 1], y, colWidths[c + 1], rowH, {
      text: pct(r.t / d.mx),
      bg,
      font: font(fs),
      color: '#0f172a',
      padX: 2,
    });
    y += rowH;
  });

  const avgTotal = d.rows.reduce((a, r) => a + r.t, 0) / n;
  drawPdfCell(ctx, colXs[0], y, colWidths[0] + colWidths[1], rowH, {
    text: 'O‘rtacha ko‘rsatkich',
    bg: '#f1f5f9',
    align: 'right',
    font: font(fs, { bold: true }),
    color: '#0f172a',
    padX: 7,
  });
  let fc = 2;
  d.lv.forEach(([k]) => {
    d.idx[k].forEach(() => {
      drawPdfCell(ctx, colXs[fc], y, colWidths[fc], rowH, {
        text: '',
        bg: '#f1f5f9',
        font: font(fs, { bold: true }),
      });
      fc++;
    });
    const avgLvBall = d.rows.reduce((a, r) => a + r.b[k], 0) / n;
    const avgLvPct = d.rows.reduce((a, r) => a + (d.mxL[k] ? r.b[k] / d.mxL[k] : 0), 0) / n;
    drawPdfCell(ctx, colXs[fc], y, colWidths[fc], rowH, {
      text: fmt1(avgLvBall),
      bg: '#f1f5f9',
      font: font(fs, { bold: true }),
      color: '#0f172a',
      padX: 1,
    });
    fc++;
    drawPdfCell(ctx, colXs[fc], y, colWidths[fc], rowH, {
      text: pct(avgLvPct),
      bg: '#f1f5f9',
      font: font(fs, { bold: true }),
      color: '#0f172a',
      padX: 1,
    });
    fc++;
  });
  drawPdfCell(ctx, colXs[fc], y, colWidths[fc], rowH, {
    text: fmt1(avgTotal),
    bg: '#f1f5f9',
    font: font(fs, { bold: true }),
    color: '#0f172a',
    padX: 2,
  });
  drawPdfCell(ctx, colXs[fc + 1], y, colWidths[fc + 1], rowH, {
    text: pct(d.rows.reduce((a, r) => a + r.t / d.mx, 0) / n),
    bg: '#f1f5f9',
    font: font(fs, { bold: true }),
    color: '#0f172a',
    padX: 2,
  });
  y += rowH;

  const totalTableW = colXs[colXs.length - 1] + colWidths[colWidths.length - 1] - colXs[0];
  const effLine = `Sinf samaradorligi: ${pct((gc[5] + gc[4]) / n)}  |  5 baho: ${gc[5]} ta  |  4 baho: ${gc[4]} ta  |  3 baho: ${gc[3]} ta  |  2 baho: ${gc[2]} ta`;
  drawPdfCell(ctx, colXs[0], y, totalTableW, rowH, {
    text: effLine,
    bg: '#f1f5f9',
    align: 'left',
    font: font(fs, { bold: true }),
    color: '#0f172a',
    padX: 8,
  });
  y += rowH;

  const botY = y + 9;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = font(noteFs);
  noteLines.forEach((ln, idx) => {
    ctx.fillText(ln, MX, botY + idx * noteLineH);
  });

  const sigX = W - MX - sigW;
  sigLines.forEach(([label, val], i) => {
    const sy = botY + i * 16;
    ctx.font = font(10.8, { bold: true });
    ctx.fillText(label, sigX, sy);
    const lw = ctx.measureText(label).width;
    ctx.font = font(10.8);
    ctx.fillText(val, sigX + lw, sy);
  });

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 297, 210);
  const buf = new Uint8Array(pdf.output('arraybuffer'));
  const filename = sanitizeFile(`${m.cls || 'sinf'}_${m.sub || 'fan'}_${m.q}_CHSB_tahlil.pdf`);
  triggerDownload(buf, filename, 'application/pdf');
}

export function buildDiagChartSvg(data: ClassData, W: number, H: number, fs: number, fixed = false): string {
  const cols = data.modes.dg.cols;
  const students = data.lists.dg;
  const n = students.length;
  if (!n || !cols.length) return '';

  const tots = students.map((st) => cols.reduce((a, c) => a + (c.v[st.id] || 0), 0));
  const mxT = Math.max(10, ...tots);
  const step = mxT > 100 ? 20 : 10;
  const top = Math.ceil(mxT / step) * step;

  const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.substring(i, i + 2), 16));
  const mix = (h: string, t: number, a: number) =>
    '#' +
    hx(h)
      .map((v) => Math.round(v + (t - v) * a).toString(16).padStart(2, '0'))
      .join('');

  const L = 46;
  const R = 24;
  const T = 16;
  const B = 54;
  const dw = Math.min(16, Math.round(W / 46));
  const dh = Math.round(dw * 0.55);
  const ph = H - T - B;
  const sc = (ph - dh) / top;
  const yb = T + ph;
  const bw = (W - L - R - dw) / n;
  const w = bw * 0.6;
  const dx = Math.min(8, w * 0.36);
  const dy = dx * 0.65;
  const ox = dw * 0.35;
  const oy = dh * 0.35;
  const ybar = yb - oy;
  const clr = (ci: number) => DG_PALETTE[ci % DG_PALETTE.length];
  const TX = '#262626';
  const GL = '#a6a6a6';

  let g =
    '<defs>' +
    cols
      .map((_c, ci) => {
        const k = clr(ci);
        return `<linearGradient id="dgg${ci}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${mix(
          k,
          0,
          0.14
        )}"/><stop offset=".45" stop-color="${mix(k, 255, 0.12)}"/><stop offset="1" stop-color="${mix(
          k,
          0,
          0.22
        )}"/></linearGradient>`;
      })
      .join('') +
    '</defs>';

  const yt0 = yb - sc * top;
  g += `<path d="M${L} ${yb} L${L} ${yt0} L${L + dw} ${yt0 - dh} L${L + dw} ${
    yb - dh
  } Z" fill="#f2f2f2" stroke="${GL}" stroke-width="1"/>`;

  for (let v = 0; v <= top; v += step) {
    const yf = yb - sc * v;
    g += `<path d="M${L} ${yf} L${L + dw} ${yf - dh} L${W - R} ${yf - dh}" fill="none" stroke="${
      v ? GL : '#808080'
    }" stroke-width="1"/><text x="${L - 7}" y="${
      yf + 4
    }" text-anchor="end" font-size="${fs + 1}" font-weight="700" fill="${TX}">${v}</text>`;
  }
  g += `<path d="M${L} ${yb} L${W - R - dw} ${yb} L${W - R} ${
    yb - dh
  }" fill="none" stroke="#808080" stroke-width="1"/>`;

  students.forEach((st, i) => {
    let c0 = 0;
    const x = L + ox + i * bw + bw * 0.2;
    cols.forEach((c, ci) => {
      const v = c.v[st.id] || 0;
      if (v <= 0) return;
      const yt = ybar - sc * (c0 + v);
      const yo = ybar - sc * c0;
      const k = clr(ci);
      c0 += v;
      g +=
        `<polygon points="${x + w},${yt} ${x + w + dx},${yt - dy} ${x + w + dx},${yo - dy} ${
          x + w
        },${yo}" fill="${mix(k, 0, 0.35)}"/>` +
        `<polygon points="${x},${yt} ${x + dx},${yt - dy} ${x + w + dx},${yt - dy} ${
          x + w
        },${yt}" fill="${mix(k, 255, 0.38)}"/>` +
        `<rect x="${x}" y="${yt}" width="${w}" height="${yo - yt}" fill="url(#dgg${ci})"/>`;
    });
    g += `<text x="${x + w / 2}" y="${yb + 16}" text-anchor="middle" font-size="${
      n > 34 ? fs - 1 : fs + 1
    }" font-weight="700" fill="${TX}">${i + 1}</text>`;
  });

  const lw = cols.map((c) => (c.name || '').length * fs * 0.66 + 30);
  const tw = lw.reduce((a, b) => a + b, 0);
  let lx = (W - tw) / 2;
  const ly = H - 12;
  cols.forEach((c, ci) => {
    g += `<rect x="${lx}" y="${ly - 9}" width="9" height="9" fill="${clr(
      ci
    )}"/><text x="${lx + 14}" y="${ly}" font-size="${fs + 1}" fill="${TX}">${esc(
      c.name || ''
    )}</text>`;
    lx += lw[ci];
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${
    fixed ? `width="${W}" height="${H}"` : 'width="100%" style="height:auto;display:block"'
  } font-family="Arial,sans-serif">${g}</svg>`;
}

export async function exportDiagnostikaPdf(data: ClassData) {
  const d = data.modes.dg;
  const cols = d.cols;
  const stu = data.lists.dg;
  if (!stu.length) throw new Error("Avval o'quvchilar ro'yxatini qo'shing");
  if (!cols.length) throw new Error('Kamida 1 ta ustun kerak');

  const y0 = getAcademicYear(d.date);
  const cls = (d.cls || '').replace(/[\s-]*sinf/i, '').trim();
  const nc = cols.length;

  const W = 905;
  const H = 1280;
  const MX = 24;
  const MY = 18;
  const CW = W - MX * 2;
  const FF = "Arial, 'Segoe UI', Helvetica, sans-serif";
  const font = (sz: number, opts?: { bold?: boolean }) =>
    `${opts?.bold ? '700 ' : ''}${sz}px ${FF}`;

  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const { cv, ctx } = createPdfCanvas(W, H, 2.5);

  let y = MY;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = font(13, { bold: true });
  ctx.fillText(`Sinf: ${cls} ${y0}/${y0 + 1} o‘quv yili`, MX, y);
  y += 18;
  ctx.fillText(`Fan: ${d.sub || ''}`, MX, y);
  y += 19;

  // Quarter row + 3 table header rows
  const qRowH = 20;
  const hr1 = 21;
  const hr2 = 21;
  const hr3 = 22;
  const headH = qRowH + hr1 + hr2 + hr3;

  const sigH = 62;
  let chH = stu.length <= 20 ? 255 : stu.length <= 30 ? 205 : 165;
  const maxAvailTable = H - MY - y - sigH - 12 - (chH + 14);
  if (maxAvailTable < stu.length * 13) {
    chH = Math.max(135, H - MY - y - sigH - 12 - stu.length * 13 - headH - 14);
  }
  const availRowsH = Math.max(120, H - MY - y - headH - (chH + 14) - (sigH + 12));
  const rowH = Math.max(12, Math.min(25, Math.floor(availRowsH / stu.length)));
  const fs = Math.max(8.0, Math.min(11.8, rowH * 0.56));
  const headFs = Math.max(8.2, Math.min(11, fs));

  const noW = 36;
  const jamiW = 64;
  const maxColArea = Math.min(Math.max(260, nc * 74), CW - noW - jamiW - 195);
  const rawColW = maxColArea / nc;
  const rawFioW = CW - noW - jamiW - maxColArea;
  const { colXs, colWidths } = snapGridCols(MX, [noW, rawFioW, ...Array(nc).fill(rawColW), jamiW]);

  // Quarter title above columns
  drawPdfCell(ctx, colXs[2], y, colXs[2 + nc] - colXs[2] + colWidths[2 + nc], qRowH, {
    text: d.q || '',
    font: font(12.5, { bold: true }),
    borderWidth: 0,
  });
  y += qRowH;

  // Header row 1 & 2
  drawPdfCell(ctx, colXs[0], y, colWidths[0], hr1 + hr2, {
    text: '№',
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  drawPdfCell(ctx, colXs[1], y, colWidths[1], hr1, {
    text: 'Sana',
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  drawPdfCell(ctx, colXs[1], y + hr1, colWidths[1], hr2, {
    text: 'Turi',
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  cols.forEach((c, ci) => {
    drawPdfCell(ctx, colXs[2 + ci], y, colWidths[2 + ci], hr1, {
      text: c.date || '',
      bg: '#e2e8f0',
      font: font(headFs, { bold: true }),
      padX: 2,
    });
    drawPdfCell(ctx, colXs[2 + ci], y + hr1, colWidths[2 + ci], hr2, {
      text: c.name || '',
      bg: '#e2e8f0',
      font: font(headFs, { bold: true }),
      padX: 2,
    });
  });
  drawPdfCell(ctx, colXs[2 + nc], y, colWidths[2 + nc], hr1 + hr2, {
    text: 'Jami',
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  y += hr1 + hr2;

  // Header row 3
  drawPdfCell(ctx, colXs[0], y, colWidths[0], hr3, {
    text: '',
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  drawPdfCell(ctx, colXs[1], y, colWidths[1], hr3, {
    text: 'O‘quvchining ism va familiyasi',
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  cols.forEach((c, ci) => {
    drawPdfCell(ctx, colXs[2 + ci], y, colWidths[2 + ci], hr3, {
      text: c.max > 0 ? fmtMax(c.max) : '',
      bg: '#e2e8f0',
      font: font(headFs, { bold: true }),
    });
  });
  drawPdfCell(ctx, colXs[2 + nc], y, colWidths[2 + nc], hr3, {
    text: fmtMax(cols.reduce((a, c) => a + (c.max || 0), 0)),
    bg: '#e2e8f0',
    font: font(headFs, { bold: true }),
  });
  y += hr3;

  // Student rows
  stu.forEach((st, idx) => {
    const bg = idx % 2 ? '#f8fafc' : '#ffffff';
    drawPdfCell(ctx, colXs[0], y, colWidths[0], rowH, {
      text: String(idx + 1),
      bg,
      font: font(fs),
    });
    drawPdfCell(ctx, colXs[1], y, colWidths[1], rowH, {
      text: st.name,
      bg,
      align: 'left',
      font: font(fs),
      padX: 6,
    });
    cols.forEach((c, ci) => {
      const v = c.v[st.id];
      drawPdfCell(ctx, colXs[2 + ci], y, colWidths[2 + ci], rowH, {
        text: v == null ? '' : fmtMax(v),
        bg,
        font: font(fs),
      });
    });
    const totVal = dgTotal(data, st.id);
    drawPdfCell(ctx, colXs[2 + nc], y, colWidths[2 + nc], rowH, {
      text: totVal == null ? '' : fmtMax(totVal),
      bg,
      font: font(fs, { bold: true }),
    });
    y += rowH;
  });

  // 3D SVG Chart drawn cleanly onto Canvas
  y += 10;
  const chartBoxW = CW;
  const svgStr = buildDiagChartSvg(data, chartBoxW - 8, chH - 8, 11, true);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.strokeRect(MX, y, chartBoxW, chH);
  if (svgStr) {
    const img = await loadSvgImage(svgStr);
    ctx.drawImage(img, MX + 4, y + 4, chartBoxW - 8, chH - 8);
  }
  y += chH + 12;

  // Signatures
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  [
    ['O‘IBDO‘: ', data.sig[0] || ''],
    ['Metodbirlashma rahbari: ', data.sig[1] || ''],
    ['Fan o‘qituvchisi: ', data.sig[2] || ''],
  ].forEach(([label, val], i) => {
    const sy = y + i * 20;
    ctx.font = font(12.5, { bold: true });
    ctx.fillText(label, MX, sy);
    const lw = ctx.measureText(label).width;
    ctx.font = font(12.5);
    ctx.fillText(val, MX + lw, sy);
  });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
  const buf = new Uint8Array(pdf.output('arraybuffer'));
  const filename = sanitizeFile(`Diagnostika_${d.cls || 'sinf'}_${d.sub || 'fan'}_${d.q}.pdf`);
  triggerDownload(buf, filename, 'application/pdf');
}

export async function exportDiagnostikaExcel(data: ClassData) {
  const d = data.modes.dg;
  const cols = d.cols;
  const stu = data.lists.dg;
  if (!stu.length) throw new Error("Avval o'quvchilar ro'yxatini qo'shing");

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Diagnostika');
  const FN = 'Times New Roman';
  const bd: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
  const BR = { top: bd, left: bd, bottom: bd, right: bd };
  const ctr: Partial<ExcelJS.Alignment> = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const LAST = cols.length + 3;

  ws.mergeCells(1, 1, 1, LAST);
  const t1 = ws.getCell(1, 1);
  t1.value = `${data.school || ''} — Diagnostika jadvali (${d.q || ''})`;
  t1.font = { name: FN, size: 13, bold: true };
  t1.alignment = ctr;

  ws.mergeCells(2, 1, 2, LAST);
  const t2 = ws.getCell(2, 1);
  t2.value = `${d.cls || ''} · ${d.sub || ''}`;
  t2.font = { name: FN, size: 11, bold: true };
  t2.alignment = ctr;

  const heads = [
    '№',
    "O'quvchi F.I.SH.",
    ...cols.map((c) => `${c.name}${c.date ? `\n(${c.date})` : ''}\nmax ${c.max}`),
    'Jami',
  ];
  heads.forEach((h, i) => {
    const c = ws.getCell(4, i + 1);
    c.value = h;
    c.font = { name: FN, size: 11, bold: true };
    c.alignment = ctr;
    c.border = BR;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
  });
  ws.getRow(4).height = 40;

  stu.forEach((st, r) => {
    const rowIdx = 5 + r;
    ws.getCell(rowIdx, 1).value = r + 1;
    ws.getCell(rowIdx, 2).value = st.name;
    cols.forEach((col, ci) => {
      ws.getCell(rowIdx, 3 + ci).value = col.v[st.id] ?? '';
    });
    ws.getCell(rowIdx, LAST).value = dgTotal(data, st.id) ?? '';
    for (let i = 1; i <= LAST; i++) {
      const c = ws.getCell(rowIdx, i);
      c.font = { name: FN, size: 11 };
      c.border = BR;
      c.alignment = i === 2 ? { horizontal: 'left', vertical: 'middle' } : ctr;
    }
    ws.getRow(rowIdx).height = 22;
  });

  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 32;
  for (let i = 3; i <= LAST; i++) ws.getColumn(i).width = 14;

  const buf = new Uint8Array(await wb.xlsx.writeBuffer());
  triggerDownload(
    buf,
    sanitizeFile(`Diagnostika_${d.cls || 'sinf'}_${d.sub || 'fan'}.xlsx`),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

// ===== SIFAT TAHLILI CANVAS RENDERER & PDF =====
function sfChart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  D: ReturnType<typeof computeSifatData>,
  horiz: boolean,
  sub: string
) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#d9d9d9';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  const F = (sz: number, b?: boolean) => `${b ? '700 ' : ''}${sz}px Segoe UI, Arial, sans-serif`;
  ctx.fillStyle = '#1f4e79';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = F(12, true);
  ctx.fillText(sub, x + w / 2, y + 24);

  const Sr = D.series;
  const Cl = D.classes;
  const nc = Cl.length;
  const ns = Sr.length;
  if (!nc || !ns) {
    ctx.fillStyle = '#888';
    ctx.font = F(12);
    ctx.fillText('Kamida bitta sinf va foiz yozing', x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  if (!horiz) {
    const L = x + 46;
    const R = x + w - 20;
    const T = y + 72;
    const B = y + h - 32;
    const Y = (v: number) => B - (v / 100) * (B - T);
    ctx.font = F(9.5);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let v = 0; v <= 100; v += 20) {
      ctx.strokeStyle = v ? '#e5e5e5' : '#999';
      ctx.setLineDash(v ? [3, 3] : []);
      ctx.beginPath();
      ctx.moveTo(L, Y(v));
      ctx.lineTo(R, Y(v));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#666';
      ctx.fillText(v + '%', L - 8, Y(v));
    }
    const gw = (R - L) / nc;
    const bw = Math.min(28, (gw * 0.72) / ns);
    Cl.forEach((c, i) => {
      const cx = L + gw * (i + 0.5);
      const x0 = cx - (bw * ns) / 2;
      Sr.forEach((_s, k) => {
        const v = c.v[k];
        if (v == null) return;
        ctx.fillStyle = SIFAT_COLORS[k % SIFAT_COLORS.length];
        ctx.fillRect(x0 + k * bw + 1, Y(v), bw - 2, B - Y(v));
        ctx.fillStyle = '#222';
        ctx.font = F(8.5);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(sp1(v) + '%', x0 + k * bw + bw / 2, Y(v) - 3);
      });
      ctx.fillStyle = '#222';
      ctx.font = F(10.5);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(c.label, cx, B + 6);
    });
    ctx.font = F(10);
    const items = Sr.map((s) => ctx.measureText(s.label).width + 40);
    let lx = x + (w - items.reduce((a, b) => a + b, 0)) / 2;
    Sr.forEach((s, k) => {
      ctx.fillStyle = SIFAT_COLORS[k % SIFAT_COLORS.length];
      ctx.fillRect(lx, y + 46, 22, 8);
      ctx.fillStyle = '#222';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, lx + 28, y + 50);
      lx += items[k];
    });
  } else {
    ctx.font = F(10.5);
    const lab = Math.max(30, ...Cl.map((c) => ctx.measureText(c.label).width));
    const L = x + lab + 18;
    const R = x + w - 50;
    const T = y + 46;
    const B = y + h - 44;
    const X = (v: number) => L + (v / 100) * (R - L);
    ctx.font = F(9.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let v = 0; v <= 100; v += 20) {
      ctx.strokeStyle = v ? '#e5e5e5' : '#999';
      ctx.setLineDash(v ? [3, 3] : []);
      ctx.beginPath();
      ctx.moveTo(X(v), T);
      ctx.lineTo(X(v), B);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#666';
      ctx.fillText(v + '%', X(v), B + 5);
    }
    const gh = (B - T) / nc;
    const bh = Math.min(16, (gh * 0.8) / ns);
    Cl.forEach((c, i) => {
      const cy = T + gh * (i + 0.5);
      const y0 = cy - (bh * ns) / 2;
      Sr.forEach((_s, k) => {
        const v = c.v[k];
        if (v == null) return;
        ctx.fillStyle = SIFAT_COLORS[k % SIFAT_COLORS.length];
        ctx.fillRect(L, y0 + k * bh + 1, X(v) - L, bh - 2);
        ctx.fillStyle = '#222';
        ctx.font = F(8.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(sp1(v) + '%', X(v) + 5, y0 + k * bh + bh / 2);
      });
      ctx.fillStyle = '#222';
      ctx.font = F(10.5);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, L - 8, cy);
    });
    ctx.font = F(10);
    const items = Sr.map((s) => ctx.measureText(s.label).width + 40);
    let lx = x + (w - items.reduce((a, b) => a + b, 0)) / 2;
    const ly = B + 26;
    Sr.forEach((s, k) => {
      ctx.fillStyle = SIFAT_COLORS[k % SIFAT_COLORS.length];
      ctx.fillRect(lx, ly - 4, 22, 8);
      ctx.fillStyle = '#222';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, lx + 28, ly);
      lx += items[k];
    });
  }
  ctx.restore();
}

function sfWrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, first = 0): string[] {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  let lim = maxW - first;
  words.forEach((wd) => {
    const t = cur ? cur + ' ' + wd : wd;
    if (ctx.measureText(t).width > lim && cur) {
      lines.push(cur);
      cur = wd;
      lim = maxW;
    } else {
      cur = t;
    }
  });
  if (cur) lines.push(cur);
  return lines;
}

export function renderSifatPageCanvas(
  sf: SifatState,
  schoolName: string,
  note: string,
  sc = 1.1
): HTMLCanvasElement {
  const D = computeSifatData(sf);
  const W = 827;
  const H = 1169;
  const M = 62;
  const CW = W - 2 * M;
  const cv = document.createElement('canvas');
  cv.width = W * sc;
  cv.height = H * sc;
  const ctx = cv.getContext('2d')!;
  ctx.scale(sc, sc);
  const F = (sz: number, b?: boolean) => `${b ? '700 ' : ''}${sz}px Segoe UI, Arial, sans-serif`;
  const BLUE = '#1f4e79';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  let y = 58;
  if (schoolName) {
    ctx.font = F(10);
    ctx.fillStyle = '#666';
    ctx.textAlign = 'center';
    ctx.fillText(schoolName, W / 2, y - 22);
  }
  const titleText = (sf.title || '').trim() || `${getSifatMetricName(D.m)} KO'RSATKICHLARI`;
  ctx.textAlign = 'center';
  ctx.fillStyle = BLUE;
  ctx.font = F(17, true);
  ctx.fillText(titleText, W / 2, y);
  ctx.font = F(11);
  ctx.fillStyle = '#555';
  ctx.fillText(
    `${sf.period} hisoboti bo'yicha tahliliy hujjat${sf.sub ? ' · ' + sf.sub : ''}`,
    W / 2,
    y + 22
  );
  y += 42;

  const cols = ['Sinf', ...D.series.map((s) => s.label)];
  const pre = 'Xulosa: ';
  ctx.font = F(11, true);
  const pw = ctx.measureText(pre).width;
  ctx.font = F(11);
  const lines = sfWrap(ctx, note || '', CW - 36, pw);
  const lh = 16;
  const bh = Math.max(40, lines.length * lh + 22);

  // Dynamically adapt chart & row heights so any number of classes fits 1 A4 page cleanly
  const headerH = 92;
  const footerReserved = bh + 115;
  const availMid = H - headerH - footerReserved;
  let rh = D.classes.length > 14 ? 22 : 28;
  let ch = Math.max(290, Math.min(410, 140 + D.classes.length * D.series.length * 16));
  const tableH = (D.classes.length + 1) * rh;
  if (ch + tableH + 46 > availMid) {
    rh = Math.max(16, Math.min(24, Math.floor((availMid - 270) / (D.classes.length + 1))));
    ch = Math.max(210, availMid - (D.classes.length + 1) * rh - 46);
  }

  sfChart(ctx, M, y, CW, ch, D, sf.chart === 'h', `${sf.period} sinflar bo'yicha taqqoslama diagramma`);
  y += ch + 26;

  const sec = (t: string) => {
    ctx.font = F(13, true);
    ctx.fillStyle = BLUE;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(t, M, y);
    ctx.fillStyle = BLUE;
    ctx.fillRect(M, y + 7, CW, 1.6);
    y += 16;
  };

  sec('Natijalar jadvali');
  const cw0 = Math.min(160, CW / cols.length);
  const cwr = (CW - cw0) / Math.max(1, cols.length - 1);
  const cx = (i: number) => (i === 0 ? M : M + cw0 + (i - 1) * cwr);
  const cwd = (i: number) => (i === 0 ? cw0 : cwr);

  const row = (
    cells: (string | { t: string; a: string })[],
    bg: string,
    bold?: boolean,
    color?: string
  ) => {
    const fSize = rh < 20 ? 9.5 : 11;
    cells.forEach((t, i) => {
      ctx.fillStyle = bg;
      ctx.fillRect(cx(i), y, cwd(i), rh);
      ctx.strokeStyle = '#cfcfcf';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(cx(i), y, cwd(i), rh);
      const tx = typeof t === 'object' ? t : { t, a: '' };
      ctx.font = F(fSize, bold || i === 0);
      ctx.fillStyle = color || '#333';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const mid = cx(i) + cwd(i) / 2;
      ctx.fillText(tx.t, mid - (tx.a ? 6 : 0), y + rh / 2);
      if (tx.a) {
        const tw = ctx.measureText(tx.t).width;
        ctx.fillStyle = tx.a === '↑' ? '#16a34a' : '#dc2626';
        ctx.font = F(fSize, true);
        ctx.fillText(tx.a, mid + tw / 2 + 2, y + rh / 2);
      }
    });
    y += rh;
  };

  row(cols, '#f2f4f7', true, BLUE);
  D.classes.forEach((c, r) => {
    let prev: number | null = null;
    row(
      [
        c.label,
        ...c.v.map((v) => {
          if (v == null) return '—';
          const a = sf.arrows && prev != null && Math.abs(v - prev) >= 0.05 ? (v > prev ? '↑' : '↓') : '';
          prev = v;
          return { t: spc(v), a };
        }),
      ],
      r % 2 ? '#fbfaff' : '#fff'
    );
  });

  y += 22;
  sec('Metodik xulosa');

  ctx.fillStyle = '#f7f8fc';
  ctx.fillRect(M, y, CW, bh);
  ctx.fillStyle = BLUE;
  ctx.fillRect(M, y, 4, bh);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  lines.forEach((l, i) => {
    let lx = M + 20;
    if (i === 0) {
      ctx.font = F(11, true);
      ctx.fillStyle = '#222';
      ctx.fillText(pre, lx, y + 20);
      lx += pw;
    }
    ctx.font = F(11);
    ctx.fillStyle = '#333';
    ctx.fillText(l, lx, y + 20 + i * lh);
  });

  y = Math.min(H - 36, y + bh + 38);
  ctx.font = F(11);
  ctx.fillStyle = '#333';
  ctx.fillText('Fan o‘qituvchisi: ', M, y);
  const tl = ctx.measureText('Fan o‘qituvchisi: ').width;
  ctx.font = F(11, true);
  ctx.fillText(sf.teacher || '', M + tl, y);
  ctx.fillText('Imzo:', M + CW * 0.62, y);
  ctx.fillStyle = '#555';
  ctx.fillRect(M + CW * 0.62 + 40, y + 2, 140, 0.8);

  return cv;
}

export function exportSifatPdf(sf: SifatState, schoolName: string, note: string) {
  const D = computeSifatData(sf);
  if (!D.classes.length) throw new Error('Kamida bitta sinf nomini va foizini yozing');
  if (!D.classes.some((c) => c.v.some((v) => v != null))) throw new Error('Foizlarni yozing');

  const cv = renderSifatPageCanvas(sf, schoolName, note, 2.5);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
  const filename = sanitizeFile(`Sifat_tahlili_${sf.sub || 'fan'}_${sf.period}_${D.classes.length}_sinf.pdf`);
  triggerDownload(new Uint8Array(pdf.output('arraybuffer')), filename, 'application/pdf');
}

// ===== YILLIK BSB VA CHSB HISOBOTI CANVAS & PDF =====
function hbChart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  labels: string[],
  vals: (number | null)[]
) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 11.5px "Times New Roman", Times, serif';
  ctx.fillText(title, x + w / 2, y + 18);

  const L = x + 40;
  const R = x + w - 10;
  const T = y + 30;
  const B = y + h - 30;
  const Y = (v: number) => B - (v / 100) * (B - T);
  ctx.font = '8px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= 100; v += 10) {
    ctx.strokeStyle = v ? '#e3e3e3' : '#555';
    ctx.lineWidth = v ? 0.6 : 0.9;
    ctx.beginPath();
    ctx.moveTo(L, Y(v));
    ctx.lineTo(R, Y(v));
    ctx.stroke();
    ctx.fillStyle = '#333';
    ctx.fillText(v + '%', L - 8, Y(v));
  }
  const sw = (R - L) / labels.length;
  const bw = sw * 0.32;
  labels.forEach((lb, i) => {
    const cx = L + sw * (i + 0.5);
    const v = vals[i];
    if (v != null) {
      ctx.fillStyle = '#7fb055';
      ctx.fillRect(cx - bw / 2, Y(v), bw, B - Y(v));
      ctx.strokeStyle = '#5c8f3a';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(cx - bw / 2, Y(v), bw, B - Y(v));
      ctx.fillStyle = '#111';
      ctx.font = '700 8.5px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(v), cx, Y(v) - 3);
    }
    ctx.fillStyle = '#111';
    ctx.font = '700 8px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(lb, cx, B + 7);
  });
  ctx.restore();
}

export function renderHisobotPages(hb: HisobotState, schoolName: string, sc = 1.1): HTMLCanvasElement[] {
  const W = 827;
  const H = 1169;
  const MX = 30;
  const CW = W - 2 * MX;
  const rowsAll = hb.rows.filter((r) => String(r.cls).trim() || String(r.sub).trim());
  const head = hb.title || schoolName || '';
  const pre = hb.year ? `${hb.year} o'quv ` : "O'quv ";

  const cv = document.createElement('canvas');
  cv.width = W * sc;
  cv.height = H * sc;
  const ctx = cv.getContext('2d')!;
  ctx.scale(sc, sc);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 13.5px Arial, sans-serif';
  ctx.fillText(head, W / 2, 34);
  ctx.font = '700 11px Arial, sans-serif';
  ctx.fillText(`${pre}yilining BSB va CHSB natijalari hisoboti`, W / 2, 53);

  // Build chart list (BSB then CHSB) first so we know exact space budget
  const chartItems: { title: string; labels: string[]; vals: (number | null)[] }[] = [];
  const bsbLabels = [1, 2, 3, 4].map((n) => `BSB-${n}`);
  const chsbLabels = [1, 2, 3, 4].map((n) => `CHSB-${n}`);
  rowsAll.forEach((r) => {
    if (r.bsb.some((v) => v != null)) {
      chartItems.push({ title: `${r.cls} sinf (${r.sub}) — BSB`, labels: bsbLabels, vals: r.bsb });
    }
  });
  rowsAll.forEach((r) => {
    if (r.chsb.some((v) => v != null)) {
      chartItems.push({ title: `${r.cls} sinf (${r.sub}) — CHSB`, labels: chsbLabels, vals: r.chsb });
    }
  });

  const footerSpace = hb.teacher ? 42 : 24;
  const tableTop = 66;
  const maxTableH = chartItems.length > 0 ? Math.min(340, H * 0.34) : H - tableTop - footerSpace;
  const totalTableRows = 1 + Math.max(1, rowsAll.length);
  const rh = Math.max(13, Math.min(21, Math.floor(maxTableH / totalTableRows)));

  const cols = ['Sinf', 'Fan', 'BSB-1', 'BSB-2', 'BSB-3', 'BSB-4', 'CHSB-1', 'CHSB-2', 'CHSB-3', 'CHSB-4'];
  const wd = [48, 102, ...Array(8).fill((CW - 150) / 8)];
  const xs = wd.map((_, i) => MX + wd.slice(0, i).reduce((s, v) => s + v, 0));

  let y = tableTop;
  const fSize = rh < 16 ? 7.8 : 8.8;
  const cell = (c: number, t: string, bg: string, bold?: boolean, left?: boolean) => {
    ctx.fillStyle = bg;
    ctx.fillRect(xs[c], y, wd[c], rh);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(xs[c], y, wd[c], rh);
    ctx.textAlign = left ? 'left' : 'center';
    drawCenteredCanvasText(
      ctx,
      t,
      left ? xs[c] + 5 : xs[c] + wd[c] / 2,
      y + rh / 2,
      Math.max(4, wd[c] - (left ? 8 : 4)),
      (bold ? '700 ' : '') + `${fSize}px Arial, sans-serif`,
      '#0f172a'
    );
  };

  cols.forEach((t, c) => cell(c, t, '#f7d674', true));
  y += rh;

  rowsAll.forEach((r, k) => {
    const bg = k % 2 ? '#fff' : '#fdf6e6';
    cell(0, r.cls, '#ffff66', true);
    cell(1, r.sub, bg, false, true);
    r.bsb.concat(r.chsb).forEach((v, j) => cell(2 + j, v == null ? '' : String(v), bg));
    y += rh;
  });

  if (chartItems.length > 0) {
    const chartTop = y + 14;
    const availChartH = H - footerSpace - chartTop;
    const nC = chartItems.length;
    const gridCols = nC <= 2 ? nC : nC <= 6 ? 2 : nC <= 12 ? 3 : 4;
    const gridRows = Math.ceil(nC / gridCols);
    const gx = 10;
    const gy = 10;
    const cw = (CW - gx * (gridCols - 1)) / gridCols;
    const chh = Math.max(95, Math.min(230, (availChartH - gy * (gridRows - 1)) / gridRows));

    chartItems.forEach((item, idx) => {
      const colIdx = idx % gridCols;
      const rowIdx = Math.floor(idx / gridCols);
      hbChart(
        ctx,
        MX + colIdx * (cw + gx),
        chartTop + rowIdx * (chh + gy),
        cw,
        chh,
        item.title,
        item.labels,
        item.vals
      );
    });
  }

  if (hb.teacher) {
    const sigY = H - 22;
    ctx.fillStyle = '#111';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '10px Arial, sans-serif';
    ctx.fillText('Fan o‘qituvchisi:', MX, sigY);
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText(hb.teacher, MX + 82, sigY);
    ctx.fillText('Imzo:', W - MX - 190, sigY);
    ctx.fillStyle = '#555';
    ctx.fillRect(W - MX - 156, sigY + 2, 150, 0.8);
  }

  return [cv];
}

export function exportHisobotPdf(hb: HisobotState, schoolName: string) {
  if (
    !hb.rows.some(
      (r) => (String(r.cls).trim() || String(r.sub).trim()) && r.bsb.concat(r.chsb).some((v) => v != null)
    )
  ) {
    throw new Error('Avval jurnal yuklang yoki foizlarni yozing');
  }
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pages = renderHisobotPages(hb, schoolName, 2.5);
  pdf.addImage(pages[0].toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
  const filename = sanitizeFile(`BSB_CHSB_hisobot_${hb.year || 'yil'}.pdf`);
  triggerDownload(new Uint8Array(pdf.output('arraybuffer')), filename, 'application/pdf');
}

// ===== NATIJALAR JADVALI EXCEL & PDF =====
export async function exportNatijalarExcel(nj: NatijalarState) {
  if (!nj.rows.length) throw new Error("Avval o'quvchilar ro'yxatini yuklang yoki kiriting");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Natijalar');
  const FN = 'Times New Roman';
  const bd: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
  const BR = { top: bd, left: bd, bottom: bd, right: bd };
  const ctr: Partial<ExcelJS.Alignment> = { horizontal: 'center', vertical: 'middle', wrapText: true };

  const LAST = nj.columns.length + 5;
  ws.mergeCells(1, 1, 1, LAST);
  const t1 = ws.getCell(1, 1);
  t1.value = `${nj.school || 'Umumiy natijalar jadvali'} — ${nj.quarter} (${nj.year || ''})`;
  t1.font = { name: FN, size: 13, bold: true };
  t1.alignment = ctr;

  ws.mergeCells(2, 1, 2, LAST);
  const t2 = ws.getCell(2, 1);
  t2.value = `${nj.cls ? `${nj.cls} sinf · ` : ''}${nj.sub || ''}${
    nj.teacher ? ` · O'qituvchi: ${nj.teacher}` : ''
  }`;
  t2.font = { name: FN, size: 11, bold: true };
  t2.alignment = ctr;

  const heads = [
    '№',
    'O‘quvchi F.I.SH.',
    ...nj.columns.map((c) => `${c.label}${c.max ? `\n(max ${c.max})` : ''}`),
    'Jami ball',
    'Foiz (%)',
    'Baho',
  ];
  heads.forEach((h, i) => {
    const c = ws.getCell(4, i + 1);
    c.value = h;
    c.font = { name: FN, size: 11, bold: true };
    c.alignment = ctr;
    c.border = BR;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
  });
  ws.getRow(4).height = 38;

  const maxTotal = nj.columns.reduce((acc, c) => acc + (c.max || 0), 0);

  nj.rows.forEach((r, idx) => {
    const rowIdx = 5 + idx;
    let sum = 0;
    nj.columns.forEach((col) => {
      const v = Number(r.scores[col.key]);
      if (isFinite(v)) sum += v;
    });
    const percent = maxTotal > 0 ? Math.round((sum / maxTotal) * 1000) / 10 : 0;
    const gr = r.grade ?? (maxTotal > 0 ? getGrade(percent, [86, 66, 30]) : '');

    ws.getCell(rowIdx, 1).value = idx + 1;
    ws.getCell(rowIdx, 2).value = r.name;
    nj.columns.forEach((col, ci) => {
      ws.getCell(rowIdx, 3 + ci).value = r.scores[col.key] ?? '';
    });
    ws.getCell(rowIdx, nj.columns.length + 3).value = Math.round(sum * 10) / 10;
    ws.getCell(rowIdx, nj.columns.length + 4).value = maxTotal > 0 ? `${percent}%` : '';
    ws.getCell(rowIdx, nj.columns.length + 5).value = gr;

    for (let i = 1; i <= LAST; i++) {
      const c = ws.getCell(rowIdx, i);
      c.font = { name: FN, size: 11 };
      c.border = BR;
      c.alignment = i === 2 ? { horizontal: 'left', vertical: 'middle' } : ctr;
    }
    ws.getRow(rowIdx).height = 22;
  });

  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 32;
  for (let i = 3; i <= LAST; i++) ws.getColumn(i).width = 13;

  const buf = new Uint8Array(await wb.xlsx.writeBuffer());
  triggerDownload(
    buf,
    sanitizeFile(`Natijalar_${nj.cls || 'sinf'}_${nj.sub || 'fan'}_${nj.quarter}.xlsx`),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export async function exportNatijalarPdf(nj: NatijalarState, thresholds: [number, number, number]) {
  if (!nj.rows.length) throw new Error("Avval o'quvchilar ro'yxatini yuklang yoki kiriting");
  const maxTotal = nj.columns.reduce((acc, c) => acc + (c.max || 0), 0);

  const W = 1280;
  const H = 905;
  const MX = 20;
  const MY = 16;
  const CW = W - MX * 2;
  const FF = "Arial, 'Segoe UI', Helvetica, sans-serif";
  const font = (sz: number, opts?: { bold?: boolean }) =>
    `${opts?.bold ? '700 ' : ''}${sz}px ${FF}`;

  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const { cv, ctx } = createPdfCanvas(W, H, 2.5);

  let y = MY;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.font = font(16, { bold: true });
  ctx.fillText(nj.school || 'Umumiy natijalar jadvali', W / 2, y);
  y += 21;

  ctx.font = font(13, { bold: true });
  ctx.fillText(`${nj.cls ? `${nj.cls} sinf · ` : ''}${nj.sub || ''} · ${nj.quarter}`.trim(), W / 2, y);
  y += 22;

  const n = nj.rows.length;
  const bottomH = nj.teacher ? 56 : 34;
  const headH = 38;
  const availRowsH = Math.max(140, H - MY - y - headH - bottomH);
  const rowH = Math.max(12, Math.min(25, Math.floor(availRowsH / n)));
  const fs = Math.max(8.0, Math.min(11.8, rowH * 0.56));
  const headFs = Math.max(8.2, Math.min(10.8, fs));
  const hdrBorder = '#475569';

  const noW = 36;
  const fioW = Math.max(205, Math.min(265, Math.round(CW * 0.22)));
  const jamiW = 72;
  const foizW = 72;
  const bahoW = 62;
  const dynCount = Math.max(1, nj.columns.length);
  const dynW = (CW - noW - fioW - jamiW - foizW - bahoW) / dynCount;
  const { colXs, colWidths } = snapGridCols(MX, [
    noW,
    fioW,
    ...nj.columns.map(() => dynW),
    jamiW,
    foizW,
    bahoW,
  ]);

  // Table header
  const headCells: PdfCellLine[][] = [
    [{ text: '№', font: font(headFs, { bold: true }), color: '#ffffff' }],
    [{ text: 'O‘quvchi F.I.SH.', font: font(headFs, { bold: true }), color: '#ffffff' }],
    ...nj.columns.map((c) => {
      const lines: PdfCellLine[] = [{ text: c.label, font: font(headFs, { bold: true }), color: '#ffffff' }];
      if (c.max) {
        lines.push({
          text: `(${c.max})`,
          font: font(Math.max(7.2, headFs - 1.2)),
          color: '#e2e8f0',
        });
      }
      return lines;
    }),
    [{ text: 'Jami', font: font(headFs, { bold: true }), color: '#ffffff' }],
    [{ text: 'Foiz', font: font(headFs, { bold: true }), color: '#ffffff' }],
    [{ text: 'Baho', font: font(headFs, { bold: true }), color: '#ffffff' }],
  ];
  headCells.forEach((lines, ci) => {
    drawPdfCell(ctx, colXs[ci], y, colWidths[ci], headH, {
      lines,
      bg: '#1f2a4d',
      borderColor: hdrBorder,
      font: font(headFs, { bold: true }),
      color: '#ffffff',
    });
  });
  y += headH;

  // Student rows
  const counts = { 5: 0, 4: 0, 3: 0, 2: 0 };
  nj.rows.forEach((r, idx) => {
    let sum = 0;
    nj.columns.forEach((col) => {
      const v = Number(r.scores[col.key]);
      if (isFinite(v)) sum += v;
    });
    const percent = maxTotal > 0 ? Math.round((sum / maxTotal) * 1000) / 10 : 0;
    const gr = (r.grade as 5 | 4 | 3 | 2) ?? (maxTotal > 0 ? getGrade(percent, thresholds) : 2);
    if (gr === 5 || gr === 4 || gr === 3 || gr === 2) counts[gr]++;

    const bg = idx % 2 ? '#f8fafc' : '#ffffff';
    const rowVals = [
      { text: String(idx + 1), bold: false },
      { text: r.name, bold: false, left: true },
      ...nj.columns.map((c) => ({ text: String(r.scores[c.key] ?? ''), bold: false })),
      { text: fmt1(sum), bold: true },
      { text: maxTotal > 0 ? `${percent}%` : '—', bold: false },
      { text: String(gr), bold: true },
    ];
    rowVals.forEach((cell, ci) => {
      drawPdfCell(ctx, colXs[ci], y, colWidths[ci], rowH, {
        text: cell.text,
        bg,
        align: cell.left ? 'left' : 'center',
        font: font(fs, { bold: cell.bold }),
        color: '#0f172a',
        padX: cell.left ? 6 : 3,
      });
    });
    y += rowH;
  });

  // Summary + teacher
  const ozl = Math.round(((counts[5] + counts[4] + counts[3]) / n) * 100);
  const sif = Math.round(((counts[5] + counts[4]) / n) * 100);
  const summaryParts: [string, string][] = [
    ['O‘zlashtirish: ', `${ozl}%`],
    ['Sifat: ', `${sif}%`],
    ['5 baho: ', `${counts[5]} ta`],
    ['4 baho: ', `${counts[4]} ta`],
    ['3 baho: ', `${counts[3]} ta`],
    ['2 baho: ', `${counts[2]} ta`],
  ];
  let sy = y + 12;
  let sx = MX;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  summaryParts.forEach(([lbl, val]) => {
    ctx.font = font(12, { bold: true });
    ctx.fillText(lbl, sx, sy);
    sx += ctx.measureText(lbl).width;
    ctx.font = font(12);
    ctx.fillText(val, sx, sy);
    sx += ctx.measureText(val).width + 24;
  });

  if (nj.teacher) {
    sy += 20;
    ctx.font = font(12, { bold: true });
    ctx.fillText('Fan o‘qituvchisi: ', MX, sy);
    const lw = ctx.measureText('Fan o‘qituvchisi: ').width;
    ctx.font = font(12);
    ctx.fillText(nj.teacher, MX + lw, sy);
  }

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 297, 210);
  triggerDownload(
    new Uint8Array(pdf.output('arraybuffer')),
    sanitizeFile(`Natijalar_${nj.cls || 'sinf'}_${nj.sub || 'fan'}_${nj.quarter}.pdf`),
    'application/pdf'
  );
}
