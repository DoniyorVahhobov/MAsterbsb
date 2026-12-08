import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Hash,
  History,
  Info,
  Pencil,
  Plus,
  Settings,
  Table2,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  GROUPS,
  LEVEL_COLORS,
  LEVEL_INFO,
  QUARTERS,
  SUBJECTS,
} from '../constants';
import { useI18n } from '../i18n';
import type {
  ClassData,
  ClassHistoryEntry,
  ClassesStore,
  CognitiveLevel,
  ModeKey,
  Student,
} from '../types';
import {
  computeChsbData,
  dgTotal,
  fmt1,
  fmtMax,
  generateChsbAutoNote,
  getChsbGroups,
  getChsbOrder,
  getClassName,
  getGrade,
  getModeMaxTotal,
  getModeStudentCount,
  getQuestionMax,
  getStudentScoreCell,
  getStudentTotal,
  sortClasses,
} from '../utils/calculations';
import {
  isJunkRowText,
  parseRosterAndDiagnostika,
} from '../utils/emaktabParser';
import {
  buildDiagChartSvg,
  exportBsbOrChsbExcel,
  exportBsbPdf,
  exportChsbPdf,
  exportDiagnostikaExcel,
  exportDiagnostikaPdf,
} from '../utils/exporters';

interface WorkViewProps {
  mode: ModeKey;
  store: ClassesStore;
  data: ClassData;
  step: number;
  oneMode: boolean | null;
  onStepChange: (step: number) => void;
  onOneModeChange: (val: boolean) => void;
  onUpdateData: (updater: (prev: ClassData) => ClassData) => void;
  onSwitchClass: (id: string) => void;
  onNewClass: () => void;
  onSaveToHistory: (mode: 'bsb' | 'chsb', silent?: boolean) => void;
  onOpenHistory: () => void;
  onOpenHistoryEntry: (entry: ClassHistoryEntry) => void;
  onToast: (msg: string, undo?: () => void) => void;
  onAskConfirm: (msg: string, action: () => void, danger?: boolean) => void;
}

function sanitizePositiveDecimal(raw: string): string {
  const normalized = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const firstDot = normalized.indexOf('.');
  if (firstDot === -1) {
    return normalized.replace(/^0+(?=\d)/, '');
  }
  const beforeDot = normalized.slice(0, firstDot);
  const afterDot = normalized.slice(firstDot + 1).replace(/\./g, '');
  if (beforeDot === '') {
    return '.' + afterDot;
  }
  const intPart = beforeDot.replace(/^0+(?=\d)/, '') || '0';
  return intPart + '.' + afterDot;
}

interface DecimalInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | '';
  minPositive?: boolean;
  max?: number;
  onCommit: (num: number) => void;
  onEmpty?: () => void;
}

const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  minPositive = false,
  max,
  onCommit,
  onEmpty,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const externalDisplay = value === '' || value == null ? '0' : String(value);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const startVal = value === '' || value == null ? '' : String(value);
    setFocused(true);
    setDraft(startVal);
    e.currentTarget.select();
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = sanitizePositiveDecimal(e.target.value);
    setDraft(clean);

    if (clean === '' || clean === '.') {
      if (!minPositive) onEmpty?.();
      return;
    }

    const parsed = parseFloat(clean);
    if (!isFinite(parsed) || parsed < 0) {
      if (!minPositive) onEmpty?.();
      return;
    }

    if (minPositive && parsed <= 0) {
      // Wait for user to finish typing e.g. "0.5"
      return;
    }

    if (max != null && parsed > max) {
      const clamped = Math.round(max * 10000) / 10000;
      setDraft(String(clamped));
      onCommit(clamped);
      return;
    }

    const rounded = Math.round(parsed * 10000) / 10000;
    onCommit(rounded);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const parsed = parseFloat(draft);
    if (draft === '' || draft === '.' || !isFinite(parsed) || parsed < 0) {
      if (!minPositive) onEmpty?.();
    } else if (minPositive && parsed <= 0) {
      // Revert invalid <= 0 value to stored value on blur
    } else {
      const clamped = max != null && parsed > max ? max : parsed;
      onCommit(Math.round(clamped * 10000) / 10000);
    }
    setFocused(false);
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={focused ? draft : externalDisplay}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
};

export const WorkView: React.FC<WorkViewProps> = ({
  mode,
  store,
  data,
  step,
  oneMode,
  onStepChange,
  onOneModeChange,
  onUpdateData,
  onSwitchClass,
  onNewClass,
  onSaveToHistory,
  onOpenHistory,
  onOpenHistoryEntry,
  onToast,
  onAskConfirm,
}) => {
  const { lang, tr, tSubject, tQuarter, tGroup, tLevel } = useI18n();
  const STEPS = [
    tr('Ma’lumotlar', 'Данные'),
    tr('Savollar', 'Вопросы'),
    tr('O‘quvchilar', 'Ученики'),
    tr('Ballar', 'Баллы'),
  ];
  const [newStudentName, setNewStudentName] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [currentOneIdx, setCurrentOneIdx] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 820 : false
  );
  const [busyExport, setBusyExport] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const students = data.lists[mode];
  const isChsb = mode === 'chsb';
  const isDiag = mode === 'dg';
  const effectiveOneMode =
    !isDiag && step === 4 && (oneMode == null ? isMobileViewport : oneMode);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth <= 820);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setBulkText(students.map((s) => s.name).join('\n'));
  }, [students]);

  useEffect(() => {
    if (currentOneIdx >= students.length) {
      setCurrentOneIdx(Math.max(0, students.length - 1));
    }
  }, [students.length, currentOneIdx]);

  const activeConfig = data.modes[mode];
  const clsMatch = String(activeConfig.cls || '').match(/(\d{1,2})\s*-?\s*([A-Za-z])?/);
  const clsNum = clsMatch ? clsMatch[1] : '';
  const clsLet = clsMatch && clsMatch[2] ? clsMatch[2].toUpperCase() : '';

  const maxTotal = isDiag
    ? data.modes.dg.cols.reduce((a, c) => a + (c.max || 0), 0)
    : getModeMaxTotal(data, mode);

  const sortedClasses = useMemo(() => sortClasses(store), [store]);

  const subjectOptions = useMemo(() => {
    if (activeConfig.sub && !SUBJECTS.includes(activeConfig.sub)) {
      return [activeConfig.sub, ...SUBJECTS];
    }
    return SUBJECTS;
  }, [activeConfig.sub]);

  const updateMetaField = (field: string, value: string) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      (next.modes[mode] as unknown as Record<string, unknown>)[field] = value;
      return next;
    });
  };

  const updateClassNumberLetter = (num: string, letChar: string) => {
    const formatted = num ? `${num}${letChar ? `-${letChar}` : ''} Sinf` : '';
    updateMetaField('cls', formatted);
  };

  const handleBsbQuestionCount = (n: number) => {
    const clamped = Math.max(1, Math.min(10, n));
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      next.modes.bsb.n = clamped;
      while (next.modes.bsb.max.length < clamped) next.modes.bsb.max.push(10);
      return next;
    });
  };

  const handleBsbMaxChange = (idx: number, val: number) => {
    if (!isFinite(val) || val <= 0) return;
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      next.modes.bsb.max[idx] = val;
      next.lists.bsb.forEach((s) => {
        const arr = s.sc.bsb || [];
        if (typeof arr[idx] === 'number' && (arr[idx] as number) > val) {
          arr[idx] = val;
        }
      });
      return next;
    });
  };

  const handleChsbLevelCount = (lv: CognitiveLevel, count: number) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const cnt = { ...next.modes.chsb.cnt, [lv]: count };
      if (cnt.B + cnt.Q + cnt.M < 1) {
        onToast(tr("Kamida 1 ta savol bo'lishi kerak", 'Должен быть хотя бы 1 вопрос'));
        return prev;
      }
      const order = getChsbOrder(next);
      next.modes.chsb.cnt = cnt;
      next.modes.chsb.lv = order.flatMap((k) => Array(cnt[k]).fill(k)) as CognitiveLevel[];
      next.modes.chsb.n = next.modes.chsb.lv.length;
      // Rebuild per-question max cleanly from pts for the new count
      next.modes.chsb.max = next.modes.chsb.lv.map((k) => next.modes.chsb.pts[k] || 10);
      return next;
    });
  };

  const handleChsbLevelPts = (lv: CognitiveLevel, val: number) => {
    if (!isFinite(val) || val <= 0) return;
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      next.modes.chsb.pts[lv] = val;
      next.modes.chsb.max = Array.from({ length: next.modes.chsb.n }, (_, i) => {
        const qLv = next.modes.chsb.lv[i] || 'B';
        if (qLv === lv) return val;
        return next.modes.chsb.max?.[i] ?? next.modes.chsb.pts[qLv] ?? 10;
      });
      next.lists.chsb.forEach((st) => {
        const arr = st.sc.chsbPts;
        if (arr) {
          next.modes.chsb.lv.forEach((qLv, i) => {
            if (qLv === lv && typeof arr[i] === 'number' && (arr[i] as number) > val) {
              arr[i] = val;
            }
          });
        }
      });
      return next;
    });
  };

  const handleChsbLevelOrderChange = (lv: CognitiveLevel, targetPos: number) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const curOrder = getChsbOrder(next);
      const curIdx = curOrder.indexOf(lv);
      if (curIdx === -1 || curIdx === targetPos || targetPos < 0 || targetPos > 2) return prev;
      const nextOrder = [...curOrder];
      const displaced = nextOrder[targetPos];
      nextOrder[targetPos] = lv;
      nextOrder[curIdx] = displaced;
      next.modes.chsb.order = nextOrder;

      const oldLv = next.modes.chsb.lv;
      const byLevel: Record<CognitiveLevel, number[]> = { B: [], Q: [], M: [] };
      for (let i = 0; i < next.modes.chsb.n; i++) {
        byLevel[oldLv[i] || 'B'].push(i);
      }
      const newPerm = nextOrder.flatMap((k) => byLevel[k]);
      next.modes.chsb.lv = newPerm.map((oldI) => oldLv[oldI] || 'B');
      next.modes.chsb.max = newPerm.map(
        (oldI) => next.modes.chsb.max?.[oldI] ?? next.modes.chsb.pts[oldLv[oldI] || 'B'] ?? 10
      );
      next.lists.chsb.forEach((st) => {
        if (st.sc.chsb) {
          const oldArr = [...st.sc.chsb];
          st.sc.chsb = newPerm.map((oldI) => oldArr[oldI] ?? 0);
        }
        if (st.sc.chsbPts) {
          const oldPts = [...st.sc.chsbPts];
          st.sc.chsbPts = newPerm.map((oldI) => oldPts[oldI] ?? '');
        }
      });
      return next;
    });
  };

  const handleChsbQuestionMaxChange = (qIdx: number, val: number) => {
    if (!isFinite(val) || val <= 0) return;
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const maxArr = Array.from({ length: next.modes.chsb.n }, (_, i) =>
        next.modes.chsb.max?.[i] ?? next.modes.chsb.pts[next.modes.chsb.lv[i] || 'B'] ?? 10
      );
      maxArr[qIdx] = val;
      next.modes.chsb.max = maxArr;
      next.lists.chsb.forEach((st) => {
        const arr = st.sc.chsbPts;
        if (arr && typeof arr[qIdx] === 'number' && (arr[qIdx] as number) > val) {
          arr[qIdx] = val;
        }
      });
      return next;
    });
  };

  const handleChsbQuestionLevelChange = (qIdx: number, nextLv: CognitiveLevel) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const oldLv = next.modes.chsb.lv[qIdx] || 'B';
      if (oldLv === nextLv) return prev;
      next.modes.chsb.lv[qIdx] = nextLv;
      const cnt: Record<CognitiveLevel, number> = { B: 0, Q: 0, M: 0 };
      next.modes.chsb.lv.forEach((k) => {
        cnt[k || 'B']++;
      });
      next.modes.chsb.cnt = cnt;
      // Update question max if it was matching the previous level's default pts
      const curMax = next.modes.chsb.max?.[qIdx] ?? next.modes.chsb.pts[oldLv];
      if (curMax === next.modes.chsb.pts[oldLv]) {
        const maxArr = Array.from({ length: next.modes.chsb.n }, (_, i) =>
          next.modes.chsb.max?.[i] ?? next.modes.chsb.pts[next.modes.chsb.lv[i] || 'B'] ?? 10
        );
        maxArr[qIdx] = next.modes.chsb.pts[nextLv];
        next.modes.chsb.max = maxArr;
      }
      return next;
    });
  };

  const handleChsbScoreInputMode = (target: 'toggle' | 'points') => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const cur = next.modes.chsb.scoreInput || 'toggle';
      if (cur === target) return prev;
      next.modes.chsb.scoreInput = target;
      if (target === 'points') {
        next.lists.chsb.forEach((st) => {
          if (!st.sc.chsbPts) st.sc.chsbPts = [];
          for (let i = 0; i < next.modes.chsb.n; i++) {
            if (st.sc.chsbPts[i] == null || st.sc.chsbPts[i] === '') {
              const qMax =
                next.modes.chsb.max?.[i] ?? next.modes.chsb.pts[next.modes.chsb.lv[i] || 'B'] ?? 10;
              st.sc.chsbPts[i] = st.sc.chsb?.[i] === 1 ? qMax : 0;
            }
          }
        });
      } else {
        next.lists.chsb.forEach((st) => {
          if (!st.sc.chsb) st.sc.chsb = [];
          for (let i = 0; i < next.modes.chsb.n; i++) {
            const p = Number(st.sc.chsbPts?.[i]);
            if (isFinite(p)) {
              st.sc.chsb[i] = p > 0 ? 1 : 0;
            }
          }
        });
      }
      return next;
    });
  };

  const handleChsbScoreNum = (studentIdx: number, qIdx: number, num: number) => {
    const qMax = getQuestionMax(data, 'chsb', qIdx);
    const val = Math.min(Math.max(0, Math.round(num * 10000) / 10000), qMax);
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const st = next.lists.chsb[studentIdx];
      if (!st) return prev;
      if (!st.sc.chsbPts) st.sc.chsbPts = [];
      if (!st.sc.chsb) st.sc.chsb = [];
      st.sc.chsbPts[qIdx] = val;
      st.sc.chsb[qIdx] = val > 0 ? 1 : 0;
      return next;
    });
  };

  const handleChsbScoreEmpty = (studentIdx: number, qIdx: number) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const st = next.lists.chsb[studentIdx];
      if (!st) return prev;
      if (!st.sc.chsbPts) st.sc.chsbPts = [];
      if (!st.sc.chsb) st.sc.chsb = [];
      st.sc.chsbPts[qIdx] = '';
      st.sc.chsb[qIdx] = 0;
      return next;
    });
  };

  const handleAddSingleStudent = () => {
    const clean = newStudentName.trim().replace(/\s+/g, ' ');
    if (clean.length < 3) {
      onToast(tr('Familiya va ismni yozing', 'Введите фамилию и имя'));
      return;
    }
    if (isJunkRowText(clean)) {
      onToast(
        tr(
          "Ismda raqam yoki ortiqcha belgi bo'lmasin",
          'Имя не должно содержать цифр или лишних символов'
        )
      );
      return;
    }
    if (students.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
      onToast(tr("Bu o'quvchi ro'yxatda bor", 'Этот ученик уже есть в списке'));
      return;
    }
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      next.lists[mode].push({ id: next.uid++, name: clean, sc: {} });
      return next;
    });
    setNewStudentName('');
    onToast(tr(`${clean} ro‘yxatga qo‘shildi`, `${clean} добавлен(а) в список`));
  };

  const handleRemoveStudent = (idx: number) => {
    const target = students[idx];
    if (!target) return;
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      next.lists[mode].splice(idx, 1);
      return next;
    });
    onToast(
      tr(`${target.name} ro‘yxatdan olib tashlandi`, `${target.name} удалён(а) из списка`),
      () => {
        onUpdateData((prev) => {
          const next = structuredClone(prev);
          if (!next.lists[mode].some((x) => x.id === target.id)) {
            next.lists[mode].splice(Math.min(idx, next.lists[mode].length), 0, target);
          }
          return next;
        });
      }
    );
  };

  const handleSaveBulkNames = (customNames?: string[]) => {
    const list = (
      customNames ||
      bulkText
        .split('\n')
        .map((x) => x.trim().replace(/\s+/g, ' '))
        .filter((x) => x && !isJunkRowText(x))
    );

    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const oldMap = Object.fromEntries(
        next.lists[mode].map((s) => [s.name.toLowerCase(), s])
      );
      next.lists[mode] = list.map(
        (name) => oldMap[name.toLowerCase()] || { id: next.uid++, name, sc: {} }
      );
      return next;
    });
    onToast(tr(`Ro'yxat saqlandi: ${list.length} ta o'quvchi`, `Список сохранён: ${list.length} уч.`));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const { names, diagInfo } = parseRosterAndDiagnostika(buffer);
      if (!names.length) {
        onToast(
          tr("Fayldan o'quvchilar ro'yxati topilmadi", 'Список учеников в файле не найден')
        );
        return;
      }
      setBulkText(names.join('\n'));
      handleSaveBulkNames(names);

      if (diagInfo && diagInfo.cols.length > 0) {
        onUpdateData((prev) => {
          const next = structuredClone(prev);
          const oldDg = Object.fromEntries(
            next.lists.dg.map((s) => [s.name.toLowerCase(), s])
          );
          next.lists.dg = names.map(
            (name) => oldDg[name.toLowerCase()] || { id: next.uid++, name, sc: {} }
          );
          const dgList = next.lists.dg;
          next.modes.dg.cols = diagInfo.cols.slice(0, 6).map((col) => {
            const v: Record<number, number> = {};
            dgList.forEach((st) => {
              const found = col.by[st.name.toLowerCase()];
              if (found != null) v[st.id] = found;
            });
            return { name: col.name, date: col.date, max: col.max, v };
          });
          if (diagInfo.cls) next.modes.dg.cls = `${diagInfo.cls} Sinf`;
          if (diagInfo.sub) next.modes.dg.sub = diagInfo.sub;
          if (diagInfo.q) next.modes.dg.q = diagInfo.q;
          if (diagInfo.y1) next.modes.dg.date = `${diagInfo.y1}-10-01`;
          if (diagInfo.teacher && !next.sig[2]) next.sig[2] = diagInfo.teacher;

          ['bsb', 'chsb'].forEach((k) => {
            const m = next.modes[k as 'bsb' | 'chsb'];
            if (!m.cls && next.modes.dg.cls) m.cls = next.modes.dg.cls;
            if (!m.sub && next.modes.dg.sub) m.sub = next.modes.dg.sub;
          });
          return next;
        });
        onToast(
          tr(
            `${names.length} ta o‘quvchi va Diagnostika uchun ${diagInfo.cols
              .map((c) => c.name)
              .join(', ')} ballari yuklandi`,
            `Загружено ${names.length} уч. и баллы для Диагностики (${diagInfo.cols
              .map((c) => c.name)
              .join(', ')})`
          )
        );
      }
    } catch {
      onToast(tr("Faylni o'qib bo'lmadi", 'Не удалось прочитать файл'));
    } finally {
      e.target.value = '';
    }
  };

  const handleBsbScoreNum = (studentIdx: number, qIdx: number, num: number) => {
    const qMax = getQuestionMax(data, 'bsb', qIdx);
    const val = Math.min(Math.max(0, Math.round(num * 10000) / 10000), qMax);
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const st = next.lists.bsb[studentIdx];
      if (!st) return prev;
      if (!st.sc.bsb) st.sc.bsb = [];
      st.sc.bsb[qIdx] = val;
      return next;
    });
  };

  const handleBsbScoreEmpty = (studentIdx: number, qIdx: number) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const st = next.lists.bsb[studentIdx];
      if (!st) return prev;
      if (!st.sc.bsb) st.sc.bsb = [];
      st.sc.bsb[qIdx] = '';
      return next;
    });
  };

  const handleChsbToggle = (studentIdx: number, qIdx: number, forceVal?: 0 | 1) => {
    onUpdateData((prev) => {
      const next = structuredClone(prev);
      const st = next.lists.chsb[studentIdx];
      if (!st) return prev;
      if (!st.sc.chsb) st.sc.chsb = [];
      const cur = st.sc.chsb[qIdx] === 1;
      const nextVal: 0 | 1 = forceVal != null ? forceVal : cur ? 0 : 1;
      st.sc.chsb[qIdx] = nextVal;
      if (st.sc.chsbPts) {
        const qMax =
          next.modes.chsb.max?.[qIdx] ?? next.modes.chsb.pts[next.modes.chsb.lv[qIdx] || 'B'] ?? 10;
        st.sc.chsbPts[qIdx] = nextVal === 1 ? qMax : 0;
      }
      return next;
    });
  };

  const handleGridKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    row: number,
    col: number,
    selectorPrefix: string
  ) => {
    let nr = row;
    let nc = col;
    if (e.key === 'Enter' || e.key === 'ArrowDown') nr++;
    else if (e.key === 'ArrowUp') nr--;
    else if (
      e.key === 'ArrowRight' &&
      e.currentTarget.selectionStart === e.currentTarget.value.length
    ) {
      nc++;
    } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
      nc--;
    } else {
      return;
    }
    e.preventDefault();
    const target = document.querySelector<HTMLInputElement>(
      `input[data-grid="${selectorPrefix}-${nr}-${nc}"]`
    );
    if (target) {
      target.focus();
      target.select();
    }
  };

  // Summary calculations for Step 4
  const summaryStats = useMemo(() => {
    if (isDiag) return null;
    const mMode = mode as 'bsb' | 'chsb';
    const N = data.modes[mMode].n;
    const mx = getModeMaxTotal(data, mMode);
    const totals: number[] = [];
    const colSums = Array(N).fill(0);
    const gradeCounts: Record<5 | 4 | 3 | 2, number> = { 5: 0, 4: 0, 3: 0, 2: 0 };
    const lowStudents: { idx: number; name: string; pct: number }[] = [];

    students.forEach((s, idx) => {
      const t = getStudentTotal(s, mMode, data);
      totals.push(t);
      const p = mx > 0 ? (t / mx) * 100 : 0;
      const g = getGrade(p, data.th);
      gradeCounts[g]++;
      if (isChsb && mx > 0 && p < data.th[2]) {
        lowStudents.push({ idx, name: s.name, pct: Math.round(p) });
      }
      for (let i = 0; i < N; i++) {
        colSums[i] += getStudentScoreCell(s, mMode, i, data) || 0;
      }
    });

    const n = students.length || 1;
    const avgTotal = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
    const avgCol = colSums.map((c) => c / n);
    return { totals, avgTotal, avgCol, gradeCounts, lowStudents, mx };
  }, [data, students, mode, isDiag, isChsb]);

  // Diagnostika helpers
  const handleDiagImportFromMode = (colIdx: number) => {
    const col = data.modes.dg.cols[colIdx];
    if (!col) return;
    const srcMode: 'bsb' | 'chsb' = /chsb/i.test(col.name) ? 'chsb' : 'bsb';
    onAskConfirm(
      tr(
        `«${col.name || 'Ustun'}» ustuniga joriy ${srcMode.toUpperCase()} natijalari yuklansinmi? Oldingi qiymatlar almashadi.`,
        `Загрузить текущие результаты ${srcMode.toUpperCase()} в столбец «${col.name || 'Столбец'}»? Предыдущие значения будут заменены.`
      ),
      () => {
        let count = 0;
        onUpdateData((prev) => {
          const next = structuredClone(prev);
          const targetCol = next.modes.dg.cols[colIdx];
          const srcList = next.lists[srcMode];
          const srcMax = getModeMaxTotal(next, srcMode);
          targetCol.max = srcMax;

          if (!next.lists.dg.length) {
            next.lists.dg = srcList.map((s) => ({
              id: next.uid++,
              name: s.name,
              sc: {},
            }));
          }

          const byName = new Map<string, number>();
          srcList.forEach((st) => {
            byName.set(st.name.toLowerCase(), getStudentTotal(st, srcMode, next));
          });

          targetCol.v = {};
          next.lists.dg.forEach((st) => {
            const val = byName.get(st.name.toLowerCase());
            if (val != null) {
              targetCol.v[st.id] = val;
              count++;
            }
          });

          const dt = next.modes[srcMode].date;
          if (dt) targetCol.date = `${dt.slice(8, 10)}.${dt.slice(5, 7)}`;
          return next;
        });
        onToast(
          tr(
            `${srcMode.toUpperCase()} natijalari olindi: ${count} ta o‘quvchi`,
            `Загружены результаты ${srcMode.toUpperCase()}: ${count} уч.`
          )
        );
      }
    );
  };

  const runExport = async (key: string, fn: () => Promise<void> | void) => {
    try {
      setBusyExport(key);
      await fn();
      if (mode === 'bsb' || mode === 'chsb') {
        onSaveToHistory(mode, true);
      }
      onToast(
        mode === 'bsb' || mode === 'chsb'
          ? tr(
              'Fayl saqlandi va sinf tarixiga yozildi',
              'Файл сохранён и добавлен в историю класса'
            )
          : tr('Fayl saqlandi', 'Файл сохранён')
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr("Faylni yaratib bo'lmadi", 'Не удалось создать файл')
      );
    } finally {
      setBusyExport(null);
    }
  };

  const diagChartSvg = useMemo(
    () => (isDiag ? buildDiagChartSvg(data, 760, 290, 11, false) : ''),
    [isDiag, data]
  );

  const chsbGroups = useMemo(() => (isChsb ? getChsbGroups(data) : []), [isChsb, data]);
  const classHistory = useMemo(
    () =>
      (data.history || []).filter((h) => (isDiag ? true : h.mode === mode)),
    [data.history, isDiag, mode]
  );

  return (
    <div className="space-y-5">
      {/* Top Class Selection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ecebf3] bg-white px-4 py-3 dark:border-[#2b2750] dark:bg-[#18152f]">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#5d5a78] dark:text-[#bbb8d6]">
            <GraduationCap className="h-4 w-4 text-[#4f46e5] dark:text-[#8079ff]" />
            <span>{tr('Sinfni tanlash:', 'Выбор класса:')}</span>
          </div>
          <select
            value={store.act}
            onChange={(e) => onSwitchClass(e.target.value)}
            aria-label={tr('Sinfni tanlash', 'Выбор класса')}
            className="rounded-xl border border-[#ecebf3] bg-[#f5f4fd] px-3 py-1.5 text-xs font-extrabold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
          >
            {sortedClasses.map((rec) => (
              <option key={rec.id} value={rec.id}>
                {getClassName(rec.data, lang)} ({getModeStudentCount(rec.data, mode)}{' '}
                {tr('o‘quvchi', 'уч.')})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onNewClass}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#cfcdea] px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50/50 dark:border-[#2b2750] dark:text-[#8079ff] dark:hover:bg-[#221e40]"
          >
            <Plus className="h-3.5 w-3.5" />
            {tr('Yangi sinf', 'Новый класс')}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenHistory}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#f5f4fd] px-3.5 py-1.5 text-xs font-bold text-[#16123a] transition-colors hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#ecebff] dark:hover:bg-[#2b2750]"
        >
          <History className="h-3.5 w-3.5 text-[#4f46e5] dark:text-[#8079ff]" />
          <span>
            {tr('Sinf tarixi', 'История класса')} ({(data.history || []).length})
          </span>
        </button>
      </div>

      {/* Step Wizard Bar for BSB & CHSB */}
      {!isDiag && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#ecebf3] bg-white p-2 dark:border-[#2b2750] dark:bg-[#18152f] sm:grid-cols-4">
          {STEPS.map((label, idx) => {
            const stepNum = idx + 1;
            const isActive = step === stepNum;
            const isDone = step > stepNum;
            return (
              <button
                key={label}
                type="button"
                onClick={() => onStepChange(stepNum)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                  isActive
                    ? 'bg-[#4f46e5] text-white shadow-sm'
                    : isDone
                      ? 'bg-[#f5f4fd] text-[#16123a] hover:bg-indigo-50 dark:bg-[#221e40] dark:text-[#ecebff]'
                      : 'text-[#5d5a78] hover:bg-[#f5f4fd] dark:text-[#9d9abb] dark:hover:bg-[#221e40]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isDone
                        ? 'bg-emerald-500 text-white'
                        : 'bg-[#ecebf3] text-[#5d5a78] dark:bg-[#2b2750] dark:text-[#bbb8d6]'
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : stepNum}
                </span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 1: Ma'lumotlar & Imzolar (also shown in Diagnostika) */}
      {(step === 1 || isDiag) && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Ma’lumotlar', 'Данные')}
                </h3>
                <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                  {tr(
                    'Hisobot sarlavhasida ko‘rinadi va brauzerda saqlanadi',
                    'Отображается в заголовке отчёта и сохраняется в браузере'
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Maktab nomi', 'Название школы')}
                </label>
                <input
                  type="text"
                  value={data.school}
                  onChange={(e) =>
                    onUpdateData((prev) => ({ ...prev, school: e.target.value }))
                  }
                  placeholder={tr(
                    "Masalan: 37-son umumiy o'rta ta'lim maktabi",
                    'Например: Общеобразовательная школа №37'
                  )}
                  className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {tr('Sana', 'Дата')}
                  </label>
                  <input
                    type="date"
                    value={activeConfig.date}
                    onChange={(e) => updateMetaField('date', e.target.value)}
                    className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {tr('Sinf', 'Класс')}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={clsNum}
                      onChange={(e) => updateClassNumberLetter(e.target.value, clsLet)}
                      aria-label={tr('Sinf raqami', 'Номер класса')}
                      className="rounded-xl border border-[#ecebf3] bg-white px-3 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                    >
                      <option value="">{tr('Raqam', 'Номер')}</option>
                      {Array.from({ length: 11 }, (_, i) => (
                        <option key={i + 1} value={String(i + 1)}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                    <select
                      value={clsLet}
                      onChange={(e) => updateClassNumberLetter(clsNum, e.target.value)}
                      aria-label={tr('Sinf harfi', 'Буква класса')}
                      className="rounded-xl border border-[#ecebf3] bg-white px-3 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                    >
                      <option value="">{tr('Harf', 'Буква')}</option>
                      {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {tr('Fan nomi', 'Предмет')}
                  </label>
                  <select
                    value={activeConfig.sub}
                    onChange={(e) => updateMetaField('sub', e.target.value)}
                    className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  >
                    <option value="">{tr('Tanlang', 'Выберите')}</option>
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>
                        {tSubject(s)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {tr('Chorak', 'Четверть')}
                  </label>
                  <select
                    value={activeConfig.q}
                    onChange={(e) => updateMetaField('q', e.target.value)}
                    className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  >
                    {QUARTERS.map((q) => (
                      <option key={q} value={q}>
                        {tQuarter(q)}
                      </option>
                    ))}
                  </select>
                </div>

                {!isDiag && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                        {mode.toUpperCase()} №
                      </label>
                      <input
                        type="text"
                        value={data.modes[mode as 'bsb' | 'chsb'].no}
                        onChange={(e) => updateMetaField('no', e.target.value)}
                        placeholder="1"
                        className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                        {tr('Guruh', 'Группа')}
                      </label>
                      <select
                        value={data.modes[mode as 'bsb' | 'chsb'].grp}
                        onChange={(e) => updateMetaField('grp', e.target.value)}
                        className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                      >
                        {GROUPS.map((g) => (
                          <option key={g} value={g}>
                            {tGroup(g)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Signatures Card */}
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Pencil className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('Tasdiqlash (imzolar)', 'Утверждение (подписи)')}
                </h3>
                <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                  {tr(
                    'PDF va Excel hujjat oxirida chiqadi',
                    'Отображаются в нижней части PDF и Excel'
                  )}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {[
                tr("O'IBDO'", 'Зам. директора (УВР)'),
                tr('Metodbirlashma rahbari', 'Рук. методобъединения'),
                tr("Fan o'qituvchisi", 'Учитель-предметник'),
              ].map((label, idx) => (
                <div key={label}>
                  <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                    {label}
                  </label>
                  <input
                    type="text"
                    value={data.sig[idx]}
                    onChange={(e) => {
                      const v = e.target.value;
                      onUpdateData((prev) => {
                        const sig: [string, string, string] = [...prev.sig];
                        sig[idx] = v;
                        return { ...prev, sig };
                      });
                    }}
                    placeholder={tr('F.I.SH.', 'Ф.И.О.')}
                    className="w-full rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Savollar */}
      {!isDiag && step === 2 && (
        <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Hash className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                {isChsb
                  ? tr(
                      'Savollar va baholash mezonlari (B · Q · M)',
                      'Вопросы и критерии оценивания (B · Q · M)'
                    )
                  : tr('Savollar va maksimal ballar', 'Вопросы и максимальные баллы')}
              </h3>
              <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                {isChsb
                  ? tr(
                      'Bilish, Qo‘llash va Mulohaza savollari soni hamda har bir savol balini belgilang',
                      'Укажите количество вопросов (Знание, Применение, Рассуждение) и балл каждого'
                    )
                  : tr(
                      'BSB savollari soni (1–10) va har bir savolning eng yuqori balini kiriting',
                      'Введите количество вопросов СОР (1–10) и максимальный балл каждого'
                    )}
              </p>
            </div>
          </div>

          {!isChsb ? (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr('Savollar soni', 'Количество вопросов')}
                </label>
                <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#ecebf3] bg-[#f5f4fd] dark:border-[#2b2750] dark:bg-[#221e40]">
                  <button
                    type="button"
                    onClick={() => handleBsbQuestionCount(data.modes.bsb.n - 1)}
                    className="px-4 py-2 text-lg font-bold text-[#16123a] hover:bg-white dark:text-[#ecebff] dark:hover:bg-[#2b2750]"
                    aria-label={tr('Kamaytirish', 'Уменьшить')}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={data.modes.bsb.n}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val)) handleBsbQuestionCount(val);
                    }}
                    className="w-16 bg-transparent text-center font-mono text-base font-bold tabular-nums text-[#16123a] outline-none dark:text-[#ecebff]"
                  />
                  <button
                    type="button"
                    onClick={() => handleBsbQuestionCount(data.modes.bsb.n + 1)}
                    className="px-4 py-2 text-lg font-bold text-[#16123a] hover:bg-white dark:text-[#ecebff] dark:hover:bg-[#2b2750]"
                    aria-label={tr("Ko'paytirish", 'Увеличить')}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {Array.from({ length: data.modes.bsb.n }, (_, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[#ecebf3] bg-[#f5f4fd]/60 p-3 dark:border-[#2b2750] dark:bg-[#221e40]/60"
                  >
                    <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                      {i + 1}-{tr('savol (max ball)', 'вопрос (макс. балл)')}
                    </label>
                    <DecimalInput
                      value={data.modes.bsb.max[i] ?? 10}
                      minPositive
                      onCommit={(num) => handleBsbMaxChange(i, num)}
                      className="w-full rounded-lg border border-[#ecebf3] bg-white px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {getChsbOrder(data).map((key, orderPos) => {
                  const info = LEVEL_INFO.find(([k]) => k === key)!;
                  const [, , color] = info;
                  const levelName = tLevel(key);
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-[#ecebf3] bg-[#f5f4fd]/60 p-4 dark:border-[#2b2750] dark:bg-[#221e40]/60"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-sm"
                            style={{ backgroundColor: color }}
                          />
                          <h4 className="text-sm font-extrabold text-[#16123a] dark:text-[#ecebff]">
                            {orderPos + 1}. {levelName} ({key})
                          </h4>
                        </div>
                        <select
                          aria-label={`${levelName} ${tr("tartib o'rni", 'порядок')}`}
                          value={orderPos}
                          onChange={(e) =>
                            handleChsbLevelOrderChange(key, parseInt(e.target.value, 10))
                          }
                          className="rounded-lg border border-[#ecebf3] bg-white px-2 py-1 text-xs font-bold text-[#4f46e5] outline-none dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#8079ff]"
                        >
                          <option value={0}>1-{tr('o‘rin', 'место')}</option>
                          <option value={1}>2-{tr('o‘rin', 'место')}</option>
                          <option value={2}>3-{tr('o‘rin', 'место')}</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                            {tr('Soni', 'Кол-во')}
                          </label>
                          <select
                            value={data.modes.chsb.cnt[key]}
                            onChange={(e) =>
                              handleChsbLevelCount(key, parseInt(e.target.value, 10) || 0)
                            }
                            className="w-full rounded-lg border border-[#ecebf3] bg-white px-2.5 py-2 text-sm font-bold text-[#16123a] outline-none dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                          >
                            {Array.from({ length: 11 }, (_, n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                            {tr('Savol bali', 'Балл вопроса')}
                          </label>
                          <DecimalInput
                            value={data.modes.chsb.pts[key]}
                            minPositive
                            onCommit={(num) => handleChsbLevelPts(key, num)}
                            className="w-full rounded-lg border border-[#ecebf3] bg-white px-2.5 py-2 font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Per-question level & ball customization */}
              <div>
                <div className="mb-2 text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr(
                    'Har bir savolning darajasi (B/Q/M) va bali:',
                    'Уровень (B/Q/M) и балл каждого вопроса:'
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                  {Array.from({ length: data.modes.chsb.n }, (_, i) => {
                    const qLv = data.modes.chsb.lv[i] || 'B';
                    const qMax = getQuestionMax(data, 'chsb', i);
                    return (
                      <div
                        key={i}
                        className="rounded-xl border border-[#ecebf3] bg-white p-2.5 dark:border-[#2b2750] dark:bg-[#18152f]"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-[#8a87a6]">
                            {i + 1}-{tr('savol', 'вопрос')}
                          </span>
                          <select
                            value={qLv}
                            aria-label={`${i + 1}-${tr('savol darajasi', 'уровень вопроса')}`}
                            onChange={(e) =>
                              handleChsbQuestionLevelChange(i, e.target.value as CognitiveLevel)
                            }
                            style={{ color: LEVEL_COLORS[qLv] }}
                            className="rounded-md border border-[#ecebf3] bg-[#f5f4fd] px-1.5 py-0.5 text-xs font-extrabold outline-none dark:border-[#2b2750] dark:bg-[#221e40]"
                          >
                            <option value="B">B</option>
                            <option value="Q">Q</option>
                            <option value="M">M</option>
                          </select>
                        </div>
                        <DecimalInput
                          value={qMax}
                          minPositive
                          onCommit={(num) => handleChsbQuestionMaxChange(i, num)}
                          aria-label={`${i + 1}-${tr('savol bali', 'балл вопроса')}`}
                          className="w-full rounded-lg border border-[#ecebf3] bg-[#f5f4fd]/60 px-2 py-1 text-center font-mono text-xs font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs font-medium text-[#5d5a78] dark:text-[#bbb8d6]">
                {tr('Jami', 'Всего')}:{' '}
                <b>
                  {data.modes.chsb.n} {tr('ta savol', 'вопр.')}
                </b>
                , {tr('maksimal ball', 'макс. балл')}:{' '}
                <b className="tabular-nums">{fmtMax(maxTotal)}</b>. {tr('Tartib', 'Порядок')}:{' '}
                <b>{getChsbOrder(data).join(' → ')}</b>.
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f5f4fd] px-4 py-3 dark:bg-[#221e40]">
            <div className="text-sm font-semibold text-[#5d5a78] dark:text-[#bbb8d6]">
              {tr('Umumiy maksimal ball:', 'Общий максимальный балл:')}
            </div>
            <div className="tabular-nums text-lg font-extrabold text-[#4f46e5] dark:text-[#8079ff]">
              {fmtMax(maxTotal)} {tr('ball', 'б.')}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: O'quvchilar (and shown in Diagnostika) */}
      {(step === 3 || isDiag) && (
        <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                  {tr('O‘quvchilar ro‘yxati', 'Список учеников')}
                </h3>
                <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                  {(isDiag ? tr('Diagnostika', 'Диагностика') : mode.toUpperCase()) +
                    tr(' bo‘limi ro‘yxati · ', ' — список раздела · ') +
                    getClassName(data, lang)}
                </p>
              </div>
            </div>
            <span className="tabular-nums text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
              {students.length} {tr('TA O‘QUVCHI', 'УЧЕНИКОВ')}
            </span>
          </div>

          {/* Class switcher chips */}
          <div className="mb-4">
            <div className="mb-2 text-[11px] font-bold tracking-wider text-[#8a87a6]">
              {tr('MENING SINFLARIM', 'МОИ КЛАССЫ')}
            </div>
            <div className="flex flex-wrap gap-2">
              {sortedClasses.map((rec) => {
                const isOpen = rec.id === store.act;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onSwitchClass(rec.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      isOpen
                        ? 'border-[#4f46e5] bg-[#4f46e5] text-white'
                        : 'border-[#ecebf3] bg-[#f5f4fd] text-[#16123a] hover:border-[#4f46e5]/40 dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]'
                    }`}
                  >
                    <span>{getClassName(rec.data, lang).replace(/ (sinf|класс)$/i, '')}</span>
                    <span
                      className={`tabular-nums ${
                        isOpen ? 'text-white/80' : 'text-[#8a87a6]'
                      }`}
                    >
                      {getModeStudentCount(rec.data, mode)} {tr('ta', 'уч.')}
                    </span>
                    {isOpen && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onNewClass}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[#cfcdea] px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-50/50 dark:border-[#2b2750] dark:text-[#8079ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr('Yangi sinf', 'Новый класс')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Current Roster + Quick Add */}
            <div className="flex flex-col justify-between space-y-3">
              <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-[#ecebf3] bg-[#f5f4fd]/50 p-3 dark:border-[#2b2750] dark:bg-[#221e40]/40">
                {students.length === 0 ? (
                  <div className="py-8 text-center text-xs font-medium text-[#8a87a6]">
                    {tr(
                      'Hali o‘quvchi yo‘q. Excel faylni tanlang, ro‘yxatni yozing yoki pastdan bittadan qo‘shing.',
                      'Учеников пока нет. Выберите файл Excel, вставьте список или добавьте по одному ниже.'
                    )}
                  </div>
                ) : (
                  students.map((s, i) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-[#16123a] dark:bg-[#18152f] dark:text-[#ecebff]"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span className="w-5 text-right font-mono text-xs text-[#8a87a6] tabular-nums">
                          {i + 1}.
                        </span>
                        <span className="truncate">{s.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStudent(i)}
                        title={tr('Ro‘yxatdan olib tashlash', 'Удалить из списка')}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSingleStudent();
                    }
                  }}
                  placeholder={tr('Yangi o‘quvchi: familiya va ism', 'Новый ученик: фамилия и имя')}
                  maxLength={80}
                  className="flex-1 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-sm font-medium text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                />
                <button
                  type="button"
                  onClick={handleAddSingleStudent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3f2fb] px-4 py-2 text-sm font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
                >
                  <Plus className="h-4 w-4" />
                  {tr('Qo‘shish', 'Добавить')}
                </button>
              </div>
              <p className="text-xs text-[#8a87a6]">
                {tr(
                  'BSB, CHSB va Diagnostikaning ro‘yxati alohida saqlanadi.',
                  'Списки для BSB, CHSB и Диагностики сохраняются отдельно.'
                )}
              </p>
            </div>

            {/* Right: eMaktab Upload + Bulk Textarea */}
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#cfcdea] bg-[#f5f4fd]/40 p-4 transition-colors hover:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]/40">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                      {tr('Excel fayl tanlash', 'Выбрать файл Excel')}
                    </div>
                    <div className="text-xs text-[#8a87a6]">
                      {tr('.xlsx, .xls yoki .csv — eMaktab jurnali', '.xlsx, .xls или .csv — журнал eMaktab')}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  {tr('Tanlash', 'Выбрать')}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  hidden
                  onChange={handleFileUpload}
                />
              </label>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#5d5a78] dark:text-[#bbb8d6]">
                  {tr(
                    'Yoki ro‘yxatni yozing / Excel ustunini nusxalab qo‘ying',
                    'Или введите список / вставьте столбец из Excel'
                  )}
                </label>
                <textarea
                  rows={5}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={tr('Azizov Anvar\nKarimova Madina', 'Азизов Анвар\nКаримова Мадина')}
                  className="w-full rounded-xl border border-[#ecebf3] bg-white p-3 text-sm font-medium text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveBulkNames()}
                  className="rounded-xl bg-[#4f46e5] px-4 py-2 text-sm font-bold text-white hover:bg-[#4338ca]"
                >
                  {tr('Ro‘yxatni saqlash', 'Сохранить список')}
                </button>
                <span className="flex items-center gap-1.5 text-xs text-[#8a87a6]">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#4f46e5]" />
                  {tr(
                    'Fan jurnalida BSB/CHSB ballari bo‘lsa, Diagnostikaga o‘zi tushadi.',
                    'Если в журнале есть баллы BSB/CHSB, они автоматически попадут в Диагностику.'
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Ballar (BSB & CHSB) */}
      {!isDiag && step === 4 && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-3 sm:p-4 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
                  <Pencil className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                    {isChsb
                      ? tr('To‘g‘ri javoblarni belgilang', 'Отметьте верные ответы')
                      : tr('Ballarni kiriting', 'Введите баллы')}
                  </h3>
                  <p className="text-xs text-[#8a87a6] dark:text-[#9d9abb]">
                    {[
                      (activeConfig.cls || '').replace(/[\s-]*(sinf|класс)\s*$/i, ''),
                      activeConfig.sub ? tSubject(activeConfig.sub) : '',
                      `${mode.toUpperCase()} №${data.modes[mode as 'bsb' | 'chsb'].no || ''}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isChsb && (
                  <div className="inline-flex rounded-xl bg-[#f5f4fd] p-1 dark:bg-[#221e40]">
                    <button
                      type="button"
                      onClick={() => handleChsbScoreInputMode('toggle')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                        (data.modes.chsb.scoreInput || 'toggle') === 'toggle'
                          ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                          : 'text-[#5d5a78] dark:text-[#9d9abb]'
                      }`}
                    >
                      ✓ / ✕
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChsbScoreInputMode('points')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                        data.modes.chsb.scoreInput === 'points'
                          ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                          : 'text-[#5d5a78] dark:text-[#9d9abb]'
                      }`}
                    >
                      {tr('Ball kiritish', 'Ввод баллов')}
                    </button>
                  </div>
                )}

                <div className="inline-flex rounded-xl bg-[#f5f4fd] p-1 dark:bg-[#221e40]">
                  <button
                    type="button"
                    onClick={() => onOneModeChange(false)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      !effectiveOneMode
                        ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                        : 'text-[#5d5a78] dark:text-[#9d9abb]'
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    {tr('Jadval', 'Таблица')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOneModeChange(true)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      effectiveOneMode
                        ? 'bg-white text-[#16123a] shadow-sm dark:bg-[#18152f] dark:text-[#ecebff]'
                        : 'text-[#5d5a78] dark:text-[#9d9abb]'
                    }`}
                  >
                    <UserRound className="h-3.5 w-3.5" />
                    {tr('Bittadan', 'По одному')}
                  </button>
                </div>
              </div>
            </div>

            {/* CHSB inline bar: change Bilish / Qo'llash / Mulohaza order & points right while grading */}
            {isChsb && (
              <div className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-[#ecebf3] bg-[#f5f4fd]/70 p-3 dark:border-[#2b2750] dark:bg-[#221e40]/60 md:grid-cols-3">
                {getChsbOrder(data).map((key, orderPos) => {
                  const [, , color] = LEVEL_INFO.find(([k]) => k === key)!;
                  const name = tLevel(key);
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 dark:bg-[#18152f]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate text-xs font-extrabold text-[#16123a] dark:text-[#ecebff]">
                          {name} ({key})
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <select
                          aria-label={`${name} ${tr("o'rni", 'порядок')}`}
                          value={orderPos}
                          onChange={(e) =>
                            handleChsbLevelOrderChange(key, parseInt(e.target.value, 10))
                          }
                          className="rounded-md border border-[#ecebf3] bg-[#f5f4fd] px-1.5 py-1 text-[11px] font-bold text-[#4f46e5] outline-none dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#8079ff]"
                        >
                          <option value={0}>1-{tr('o‘rin', 'место')}</option>
                          <option value={1}>2-{tr('o‘rin', 'место')}</option>
                          <option value={2}>3-{tr('o‘rin', 'место')}</option>
                        </select>
                        <DecimalInput
                          value={data.modes.chsb.pts[key]}
                          minPositive
                          onCommit={(num) => handleChsbLevelPts(key, num)}
                          title={`${name} ${tr('har bir savol bali', 'балл за каждый вопрос')}`}
                          className="w-14 rounded-md border border-[#ecebf3] bg-white px-1.5 py-1 text-center font-mono text-xs font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                        />
                        <span className="text-[11px] font-semibold text-[#8a87a6]">
                          {tr('b.', 'б.')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Export & Clear Toolbar (Zero tokens!) */}
            <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-[#ecebf3] pb-4 dark:border-[#2b2750]">
              {isChsb ? (
                <>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() => runExport('chsb-pdf', () => exportChsbPdf(data))}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4338ca] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {busyExport === 'chsb-pdf'
                      ? tr('Tayyorlanmoqda...', 'Формируется...')
                      : tr('PDF (CHSB tahlil)', 'PDF (анализ СОЧ)')}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() =>
                      runExport('chsb-xl-j', () => exportBsbOrChsbExcel(data, 'chsb', 'jadval'))
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    {tr('Excel (jadval)', 'Excel (таблица)')}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() =>
                      runExport('chsb-xl-t', () => exportBsbOrChsbExcel(data, 'chsb', 'tahlil'))
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    {tr('Excel (tahlil)', 'Excel (анализ)')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() =>
                      runExport('bsb-xl-j', () => exportBsbOrChsbExcel(data, 'bsb', 'jadval'))
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    {tr('Excel (jadval)', 'Excel (таблица)')}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() =>
                      runExport('bsb-xl-t', () => exportBsbOrChsbExcel(data, 'bsb', 'tahlil'))
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    {tr('Excel (tahlil)', 'Excel (анализ)')}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() => runExport('bsb-pdf-j', () => exportBsbPdf(data, 'j'))}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4338ca] disabled:opacity-60"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {tr('PDF (jadval)', 'PDF (таблица)')}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyExport}
                    onClick={() => runExport('bsb-pdf-t', () => exportBsbPdf(data, 't'))}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#fde047] px-3.5 py-2 text-xs font-extrabold text-[#16123a] hover:bg-amber-300 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {tr('PDF (tahlil)', 'PDF (анализ)')}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => onSaveToHistory(mode as 'bsb' | 'chsb', false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                {tr('Sinf tarixiga saqlash', 'Сохранить в историю')}
              </button>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onAskConfirm(
                      tr(
                        `Joriy (${mode.toUpperCase()}) barcha ballar tozalansinmi?`,
                        `Очистить все баллы для текущего (${mode.toUpperCase()})?`
                      ),
                      () => {
                        onUpdateData((prev) => {
                          const next = structuredClone(prev);
                          next.lists[mode as 'bsb' | 'chsb'].forEach((s) => {
                            s.sc[mode as 'bsb' | 'chsb'] = [];
                            if (mode === 'chsb') s.sc.chsbPts = [];
                          });
                          return next;
                        });
                        onToast(tr('Ballar tozalandi', 'Баллы очищены'));
                      },
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] px-3 py-2 text-xs font-semibold text-[#5d5a78] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#bbb8d6]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  {tr('Ballarni tozalash', 'Очистить баллы')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskConfirm(
                      tr(
                        `Faqat shu (${mode.toUpperCase()}) bo'limdagi barcha o'quvchilar va ularning ballari o'chirilsinmi?`,
                        `Удалить всех учеников и баллы только в этом разделе (${mode.toUpperCase()})?`
                      ),
                      () => {
                        onUpdateData((prev) => {
                          const next = structuredClone(prev);
                          next.lists[mode as 'bsb' | 'chsb'] = [];
                          return next;
                        });
                        onToast(tr('Jadval tozalandi', 'Таблица очищена'));
                      },
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {tr('Jadvalni tozalash', 'Очистить таблицу')}
                </button>
              </div>
            </div>

            {/* Table vs One-by-one Mode */}
            {students.length === 0 ? (
              <div className="py-10 text-center">
                <p className="mb-3 text-sm font-medium text-[#8a87a6]">
                  {tr(
                    'O‘quvchilar ro‘yxati bo‘sh. Avval o‘quvchilarni qo‘shing.',
                    'Список учеников пуст. Сначала добавьте учеников.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onStepChange(3)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-4 py-2 text-xs font-bold text-white"
                >
                  <Users className="h-4 w-4" />
                  {tr('O‘quvchilar qadamiga o‘tish', 'Перейти к списку учеников')}
                </button>
              </div>
            ) : effectiveOneMode ? (
              /* BITTADAN (Mobile-friendly card mode) */
              <div className="space-y-4">
                {(() => {
                  const r = Math.max(0, Math.min(students.length - 1, currentOneIdx));
                  const st = students[r];
                  const mMode = mode as 'bsb' | 'chsb';
                  const tot = getStudentTotal(st, mMode, data);
                  const pctVal = maxTotal > 0 ? (tot / maxTotal) * 100 : 0;

                  return (
                    <>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f5f4fd] p-3 dark:bg-[#221e40]">
                        <button
                          type="button"
                          disabled={r === 0}
                          onClick={() => setCurrentOneIdx(r - 1)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#16123a] shadow-sm disabled:opacity-40 dark:bg-[#18152f] dark:text-[#ecebff]"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <div className="text-center">
                          <div className="font-mono text-xs font-bold text-[#8a87a6]">
                            {r + 1} / {students.length}
                          </div>
                          <div className="text-base font-extrabold text-[#16123a] dark:text-[#ecebff]">
                            {st.name}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={r === students.length - 1}
                          onClick={() => setCurrentOneIdx(r + 1)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#16123a] shadow-sm disabled:opacity-40 dark:bg-[#18152f] dark:text-[#ecebff]"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {Array.from({ length: data.modes[mMode].n }, (_, qi) => {
                          const qMax = getQuestionMax(data, mMode, qi);
                          const curRaw = (st.sc[mMode] || [])[qi];
                          if (isChsb) {
                            const lv = data.modes.chsb.lv[qi] || 'B';
                            const isPointsMode = data.modes.chsb.scoreInput === 'points';
                            const isOn = curRaw === 1;
                            const curPtsRaw = (st.sc.chsbPts || [])[qi];
                            const curPtsVal = curPtsRaw === '' || curPtsRaw == null ? 0 : Number(curPtsRaw);
                            const showGroupHead =
                              qi === 0 || (data.modes.chsb.lv[qi - 1] || 'B') !== lv;
                            return (
                              <React.Fragment key={qi}>
                                {showGroupHead && (
                                  <div
                                    className="pt-2 text-xs font-extrabold tracking-wider uppercase"
                                    style={{ color: LEVEL_COLORS[lv] }}
                                  >
                                    {tLevel(lv)}
                                  </div>
                                )}
                                <div className="rounded-xl border border-[#ecebf3] px-4 py-2.5 dark:border-[#2b2750]">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                                      <span>
                                        {qi + 1}-{tr('savol', 'вопрос')}
                                      </span>
                                      <span
                                        className="text-xs font-extrabold"
                                        style={{ color: LEVEL_COLORS[lv] }}
                                      >
                                        {lv}
                                      </span>
                                      <span className="text-xs font-medium text-[#8a87a6]">
                                        ({tr('max', 'макс.')} {fmtMax(qMax)} {tr('ball', 'б.')})
                                      </span>
                                    </div>
                                    {!isPointsMode && (
                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleChsbToggle(r, qi, 0)}
                                          className={`flex h-9 w-11 items-center justify-center rounded-lg border text-sm font-bold ${
                                            !isOn
                                              ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-400'
                                              : 'border-[#ecebf3] text-[#8a87a6] dark:border-[#2b2750]'
                                          }`}
                                        >
                                          <X className="h-4 w-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleChsbToggle(r, qi, 1)}
                                          className={`flex h-9 w-11 items-center justify-center rounded-lg border text-sm font-bold ${
                                            isOn
                                              ? 'border-emerald-500 bg-emerald-500 text-white'
                                              : 'border-[#ecebf3] text-[#8a87a6] dark:border-[#2b2750]'
                                          }`}
                                        >
                                          <Check className="h-4 w-4" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                  {isPointsMode && (
                                    <div className="mt-2 space-y-2">
                                      <div className="flex items-center gap-2">
                                        <DecimalInput
                                          value={
                                            curPtsRaw === '' || curPtsRaw == null ? 0 : curPtsRaw
                                          }
                                          max={qMax}
                                          onCommit={(num) => handleChsbScoreNum(r, qi, num)}
                                          onEmpty={() => handleChsbScoreEmpty(r, qi)}
                                          aria-label={`${qi + 1}-${tr('savol bali', 'балл вопроса')}`}
                                          placeholder="0.0"
                                          className="w-28 rounded-lg border border-[#ecebf3] bg-white px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                                        />
                                        <span className="text-xs font-medium text-[#8a87a6]">
                                          {tr('masalan: 2.4', 'например: 2.4')}
                                        </span>
                                      </div>
                                      {Number.isInteger(qMax) && qMax >= 0 && qMax <= 12 && (
                                        <div className="flex flex-wrap gap-1.5">
                                          {Array.from({ length: qMax + 1 }, (_, k) => (
                                            <button
                                              key={k}
                                              type="button"
                                              onClick={() => handleChsbScoreNum(r, qi, k)}
                                              className={`h-8 min-w-[34px] rounded-lg border px-2 font-mono text-xs font-bold tabular-nums ${
                                                curPtsVal === k
                                                  ? 'border-[#4f46e5] bg-[#4f46e5] text-white'
                                                  : 'border-[#ecebf3] bg-white text-[#16123a] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]'
                                              }`}
                                            >
                                              {k}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </React.Fragment>
                            );
                          }

                          const curVal = curRaw === '' || curRaw == null ? 0 : Number(curRaw);
                          return (
                            <div
                              key={qi}
                              className="rounded-xl border border-[#ecebf3] p-3.5 dark:border-[#2b2750]"
                            >
                              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                                <span className="text-[#16123a] dark:text-[#ecebff]">
                                  {qi + 1}-{tr('savol', 'вопрос')}
                                </span>
                                <span className="text-[#8a87a6]">
                                  {tr('max', 'макс.')} {fmtMax(qMax)}
                                </span>
                              </div>
                              <div className="space-y-2">
                                <DecimalInput
                                  value={curRaw === '' || curRaw == null ? 0 : curRaw}
                                  max={qMax}
                                  onCommit={(num) => handleBsbScoreNum(r, qi, num)}
                                  onEmpty={() => handleBsbScoreEmpty(r, qi)}
                                  className="w-28 rounded-lg border border-[#ecebf3] bg-white px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
                                />
                                {Number.isInteger(qMax) && qMax >= 0 && qMax <= 12 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {Array.from({ length: qMax + 1 }, (_, k) => (
                                      <button
                                        key={k}
                                        type="button"
                                        onClick={() => handleBsbScoreNum(r, qi, k)}
                                        className={`h-9 min-w-[38px] rounded-lg border px-2 font-mono text-sm font-bold tabular-nums ${
                                          curVal === k
                                            ? 'border-[#4f46e5] bg-[#4f46e5] text-white'
                                            : 'border-[#ecebf3] bg-white text-[#16123a] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]'
                                        }`}
                                      >
                                        {k}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between rounded-xl bg-[#f5f4fd] p-4 dark:bg-[#221e40]">
                        <div>
                          <div className="text-[11px] font-bold text-[#8a87a6]">
                            {tr('JAMI NATIJA', 'ОБЩИЙ РЕЗУЛЬТАТ')}
                          </div>
                          <div className="tabular-nums text-xl font-extrabold text-[#16123a] dark:text-[#ecebff]">
                            {fmt1(tot)} / {fmtMax(maxTotal)}{' '}
                            <span className="text-sm font-bold text-[#4f46e5] dark:text-[#8079ff]">
                              ({fmt1(pctVal)}%)
                            </span>
                          </div>
                        </div>
                        {r < students.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => setCurrentOneIdx(r + 1)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4f46e5] px-4 py-2 text-sm font-bold text-white"
                          >
                            {tr('Keyingi', 'Следующий')}
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOneModeChange(false)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#fde047] px-4 py-2 text-sm font-extrabold text-[#16123a]"
                          >
                            <Check className="h-4 w-4" />
                            {tr('Jadvalni ko‘rish', 'Открыть таблицу')}
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              /* JADVAL (Desktop high-density grid) */
              <div className="overflow-x-auto rounded-xl border border-[#ecebf3] dark:border-[#2b2750]">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    {isChsb && (
                      <tr className="bg-[#f5f4fd] text-[11px] font-extrabold dark:bg-[#221e40]">
                        <th colSpan={2} className="border-b border-r border-[#ecebf3] px-1.5 py-1 dark:border-[#2b2750]" />
                        {chsbGroups.map((g, gi) => (
                          <th
                            key={`${g.l}-${gi}`}
                            colSpan={g.qs.length}
                            className="border-b border-r border-[#ecebf3] px-1 py-1 text-center dark:border-[#2b2750]"
                            style={{ color: LEVEL_COLORS[g.l] }}
                          >
                            {tLevel(g.l)} ({fmtMax(g.max)} {tr('b.', 'б.')})
                          </th>
                        ))}
                        <th colSpan={3} className="border-b border-[#ecebf3] px-1 py-1 dark:border-[#2b2750]" />
                      </tr>
                    )}
                    <tr className="bg-[#f5f4fd] text-xs font-bold text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]">
                      <th
                        className={`border-b border-r border-[#ecebf3] text-center dark:border-[#2b2750] ${
                          isChsb ? 'w-7 px-1 py-1.5 text-[11px]' : 'w-10 px-2 py-2.5'
                        }`}
                      >
                        №
                      </th>
                      <th
                        className={`border-b border-r border-[#ecebf3] text-left dark:border-[#2b2750] ${
                          isChsb ? 'min-w-[185px] max-w-[235px] px-2 py-1.5 text-xs' : 'min-w-[190px] px-3 py-2.5'
                        }`}
                      >
                        <div
                          className={isChsb ? 'max-w-[205px] truncate' : 'truncate'}
                          title={tr('O‘quvchi F.I.SH.', 'Ф.И.О. ученика')}
                        >
                          {tr('O‘quvchi F.I.SH.', 'Ф.И.О. ученика')}
                        </div>
                      </th>
                      {Array.from({ length: data.modes[mode as 'bsb' | 'chsb'].n }, (_, i) => {
                        const qMax = getQuestionMax(data, mode as 'bsb' | 'chsb', i);
                        return (
                          <th
                            key={i}
                            className={`border-b border-r border-[#ecebf3] text-center dark:border-[#2b2750] ${
                              isChsb ? 'min-w-[36px] px-[2px] py-1' : 'min-w-[68px] px-1.5 py-2'
                            }`}
                          >
                            {isChsb ? (
                              <div className="flex flex-col items-center gap-0.5">
                                <div
                                  className="inline-flex h-[18px] min-w-[22px] items-center justify-center rounded bg-[#e8e6f8] px-1 text-[10px] font-extrabold leading-none text-[#16123a] dark:bg-[#2d2856] dark:text-[#ecebff]"
                                  title={`${i + 1}-${tr('savol', 'вопрос')}`}
                                >
                                  {i + 1}
                                </div>
                                <select
                                  value={data.modes.chsb.lv[i] || 'B'}
                                  aria-label={`${i + 1}-${tr('savol darajasi', 'уровень вопроса')}`}
                                  title={tr('Darajani tanlang (B / Q / M)', 'Выберите уровень (B / Q / M)')}
                                  onChange={(e) =>
                                    handleChsbQuestionLevelChange(
                                      i,
                                      e.target.value as CognitiveLevel
                                    )
                                  }
                                  style={{
                                    color: LEVEL_COLORS[data.modes.chsb.lv[i] || 'B'],
                                  }}
                                  className="h-[22px] w-[32px] cursor-pointer appearance-none rounded border border-[#dcd9ec] bg-white px-0.5 text-center text-[10.5px] font-extrabold leading-none outline-none hover:border-[#4f46e5] focus:border-[#4f46e5] dark:border-[#342f61] dark:bg-[#18152f]"
                                >
                                  <option value="B">B</option>
                                  <option value="Q">Q</option>
                                  <option value="M">M</option>
                                </select>
                                <DecimalInput
                                  value={qMax}
                                  minPositive
                                  onCommit={(num) => handleChsbQuestionMaxChange(i, num)}
                                  aria-label={`${i + 1}-${tr('savol maksimal bali', 'макс. балл вопроса')}`}
                                  title={`${i + 1}-${tr('savol maksimal bali', 'макс. балл вопроса')}`}
                                  className="h-[22px] w-[34px] rounded border border-[#dcd9ec] bg-white px-0.5 text-center font-mono text-[10.5px] font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#342f61] dark:bg-[#18152f] dark:text-[#ecebff]"
                                />
                              </div>
                            ) : (
                              <>
                                <div>
                                  {i + 1}-{tr('savol', 'вопрос')}
                                </div>
                                <DecimalInput
                                  value={data.modes.bsb.max[i] ?? 10}
                                  minPositive
                                  onCommit={(num) => handleBsbMaxChange(i, num)}
                                  className="mt-1 w-14 rounded-md border border-[#ecebf3] bg-white px-1.5 py-0.5 text-center font-mono text-xs font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                                />
                              </>
                            )}
                          </th>
                        );
                      })}
                      <th
                        className={`border-b border-r border-[#ecebf3] text-center dark:border-[#2b2750] ${
                          isChsb ? 'min-w-[44px] px-1 py-1.5 text-[11px]' : 'min-w-[74px] px-2 py-2'
                        }`}
                      >
                        <div>{tr('JAMI', 'ИТОГО')}</div>
                        <div className="font-mono text-[10px] font-semibold text-[#8a87a6]">
                          {isChsb ? fmtMax(maxTotal) : `${tr('max', 'макс')} ${fmtMax(maxTotal)}`}
                        </div>
                      </th>
                      <th
                        className={`border-b border-r border-[#ecebf3] text-center dark:border-[#2b2750] ${
                          isChsb ? 'min-w-[42px] px-1 py-1.5 text-[11px]' : 'min-w-[74px] px-2 py-2'
                        }`}
                      >
                        {tr('FOIZ', 'ПРОЦ.')}
                      </th>
                      <th
                        className={`border-b border-[#ecebf3] text-center dark:border-[#2b2750] ${
                          isChsb ? 'w-7 px-0.5 py-1.5' : 'w-10 px-2 py-2'
                        }`}
                      >
                        <Trash2 className="mx-auto h-3.5 w-3.5 text-[#8a87a6]" />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ecebf3] dark:divide-[#2b2750]">
                    {students.map((s, r) => {
                      const tot = summaryStats?.totals[r] ?? 0;
                      const pctVal = maxTotal > 0 ? (tot / maxTotal) * 100 : 0;
                      const gr = getGrade(pctVal, data.th);
                      return (
                        <tr
                          key={s.id}
                          className="hover:bg-[#f5f4fd]/70 dark:hover:bg-[#221e40]/50"
                        >
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono text-[#8a87a6] tabular-nums dark:border-[#2b2750] ${
                              isChsb ? 'px-1 py-1 text-[11px]' : 'px-2 py-1.5 text-xs'
                            }`}
                          >
                            {r + 1}
                          </td>
                          <td
                            title={s.name}
                            className={`border-r border-[#ecebf3] font-semibold text-[#16123a] dark:border-[#2b2750] dark:text-[#ecebff] ${
                              isChsb ? 'min-w-[185px] max-w-[235px] px-2 py-1 text-xs' : 'px-3 py-1.5'
                            }`}
                          >
                            {isChsb ? (
                              <div className="max-w-[205px] truncate">{s.name}</div>
                            ) : (
                              s.name
                            )}
                          </td>
                          {Array.from(
                            { length: data.modes[mode as 'bsb' | 'chsb'].n },
                            (_, c) => {
                              const rawVal = (s.sc[mode as 'bsb' | 'chsb'] || [])[c];
                              const rawChsbPts = (s.sc.chsbPts || [])[c];
                              const isPointsMode =
                                isChsb && data.modes.chsb.scoreInput === 'points';
                              return (
                                <td
                                  key={c}
                                  className={`border-r border-[#ecebf3] text-center dark:border-[#2b2750] ${
                                    isChsb ? 'p-[2px]' : 'p-1'
                                  }`}
                                >
                                  {isChsb ? (
                                    isPointsMode ? (
                                      <DecimalInput
                                        data-grid={`chsb-${r}-${c}`}
                                        value={
                                          rawChsbPts === '' || rawChsbPts == null ? 0 : rawChsbPts
                                        }
                                        max={getQuestionMax(data, 'chsb', c)}
                                        onCommit={(num) => handleChsbScoreNum(r, c, num)}
                                        onEmpty={() => handleChsbScoreEmpty(r, c)}
                                        onKeyDown={(e) =>
                                          handleGridKeyDown(e, r, c, 'chsb')
                                        }
                                        className="w-[34px] rounded border border-transparent bg-transparent py-0.5 text-center font-mono text-[11px] font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] focus:bg-white dark:text-[#ecebff] dark:focus:bg-[#18152f]"
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleChsbToggle(r, c)}
                                        className={`mx-auto flex h-6 w-[30px] items-center justify-center rounded text-[11px] font-bold transition-colors ${
                                          rawVal === 1
                                            ? 'bg-emerald-500 text-white shadow-sm'
                                            : 'bg-[#f5f4fd] text-[#8a87a6] hover:bg-[#ecebf3] dark:bg-[#221e40]'
                                        }`}
                                      >
                                        {rawVal === 1 ? '✓' : '✕'}
                                      </button>
                                    )
                                  ) : (
                                    <DecimalInput
                                      data-grid={`bsb-${r}-${c}`}
                                      value={rawVal === '' || rawVal == null ? 0 : rawVal}
                                      max={getQuestionMax(data, 'bsb', c)}
                                      onCommit={(num) => handleBsbScoreNum(r, c, num)}
                                      onEmpty={() => handleBsbScoreEmpty(r, c)}
                                      onKeyDown={(e) =>
                                        handleGridKeyDown(e, r, c, 'bsb')
                                      }
                                      className="w-14 rounded-lg border border-transparent bg-transparent py-1 text-center font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] focus:bg-white dark:text-[#ecebff] dark:focus:bg-[#18152f]"
                                    />
                                  )}
                                </td>
                              );
                            }
                          )}
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono font-extrabold tabular-nums text-[#16123a] dark:border-[#2b2750] dark:text-[#ecebff] ${
                              isChsb ? 'px-1 py-1 text-xs' : 'px-2 py-1.5'
                            }`}
                          >
                            {fmt1(tot)}
                          </td>
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono font-extrabold tabular-nums dark:border-[#2b2750] ${
                              isChsb ? 'px-1 py-1 text-xs' : 'px-2 py-1.5'
                            } ${
                              gr >= 4
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : gr === 2
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {fmt1(pctVal)}%
                          </td>
                          <td className={`text-center ${isChsb ? 'px-0.5 py-1' : 'px-2 py-1.5'}`}>
                            <button
                              type="button"
                              onClick={() => handleRemoveStudent(r)}
                              title="O'chirish"
                              className={`inline-flex items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 ${
                                isChsb ? 'h-6 w-6' : 'h-7 w-7'
                              }`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {/* Summary Footer Rows */}
                    {summaryStats && (
                      <>
                        <tr className="bg-indigo-50/70 font-bold text-[#4f46e5] dark:bg-indigo-950/40 dark:text-[#8079ff]">
                          <td
                            colSpan={2}
                            className={`border-r border-[#ecebf3] text-right dark:border-[#2b2750] ${
                              isChsb ? 'px-2 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
                            }`}
                          >
                            {tr('USTUN BO‘YICHA O‘ZLASHTIRISH (%):', 'УСПЕВАЕМОСТЬ ПО ЗАДАНИЮ (%):')}
                          </td>
                          {summaryStats.avgCol.map((avg, i) => {
                            const qMax = getQuestionMax(data, mode as 'bsb' | 'chsb', i);
                            return (
                              <td
                                key={i}
                                className={`border-r border-[#ecebf3] text-center font-mono tabular-nums dark:border-[#2b2750] ${
                                  isChsb ? 'px-0.5 py-1.5 text-[10px]' : 'px-2 py-2 text-xs'
                                }`}
                              >
                                {fmt1(qMax ? (avg / qMax) * 100 : 0)}%
                              </td>
                            );
                          })}
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono tabular-nums dark:border-[#2b2750] ${
                              isChsb ? 'px-1 py-1.5 text-[10px]' : 'px-2 py-2 text-xs'
                            }`}
                          >
                            {fmt1(maxTotal ? (summaryStats.avgTotal / maxTotal) * 100 : 0)}%
                          </td>
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono tabular-nums dark:border-[#2b2750] ${
                              isChsb ? 'px-1 py-1.5 text-[10px]' : 'px-2 py-2 text-xs'
                            }`}
                          >
                            {fmt1(maxTotal ? (summaryStats.avgTotal / maxTotal) * 100 : 0)}%
                          </td>
                          <td />
                        </tr>
                        <tr className="bg-emerald-50/70 font-bold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                          <td
                            colSpan={2}
                            className={`border-r border-[#ecebf3] text-right dark:border-[#2b2750] ${
                              isChsb ? 'px-2 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
                            }`}
                          >
                            {tr('O‘RTACHA BALL:', 'СРЕДНИЙ БАЛЛ:')}
                          </td>
                          {summaryStats.avgCol.map((avg, i) => (
                            <td
                              key={i}
                              className={`border-r border-[#ecebf3] text-center font-mono tabular-nums dark:border-[#2b2750] ${
                                isChsb ? 'px-0.5 py-1.5 text-[10px]' : 'px-2 py-2 text-xs'
                              }`}
                            >
                              {fmt1(avg)}
                            </td>
                          ))}
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono tabular-nums dark:border-[#2b2750] ${
                              isChsb ? 'px-1 py-1.5 text-[10px]' : 'px-2 py-2 text-xs'
                            }`}
                          >
                            {fmt1(summaryStats.avgTotal)}
                          </td>
                          <td
                            className={`border-r border-[#ecebf3] text-center font-mono tabular-nums dark:border-[#2b2750] ${
                              isChsb ? 'px-1 py-1.5 text-[10px]' : 'px-2 py-2 text-xs'
                            }`}
                          >
                            {fmt1(maxTotal ? (summaryStats.avgTotal / maxTotal) * 100 : 0)}%
                          </td>
                          <td />
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* CHSB Low Score Warning */}
            {isChsb && summaryStats && summaryStats.lowStudents.length > 0 && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <b>{tr('Diqqat:', 'Внимание:')}</b>{' '}
                  {tr(
                    `${summaryStats.lowStudents.length} nafar o‘quvchi ${data.th[2]}% dan past natija ko‘rsatgan`,
                    `${summaryStats.lowStudents.length} уч. набрали ниже ${data.th[2]}%`
                  )}{' '}
                  ({summaryStats.lowStudents.map((l) => `${l.name} — ${l.pct}%`).join(', ')}).
                </div>
              </div>
            )}

            {/* Stats Row */}
            {summaryStats && students.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                <div className="rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                  <div className="tabular-nums text-lg font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {students.length}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('O‘quvchi', 'Учеников')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                  <div className="tabular-nums text-lg font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {fmt1(summaryStats.avgTotal)}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('O‘rtacha ball', 'Средний балл')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                  <div className="tabular-nums text-lg font-extrabold text-[#4f46e5] dark:text-[#8079ff]">
                    {fmt1(maxTotal ? (summaryStats.avgTotal / maxTotal) * 100 : 0)}%
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('O‘rtacha foiz', 'Средний %')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                  <div className="tabular-nums text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {Math.round(
                      ((summaryStats.gradeCounts[5] +
                        summaryStats.gradeCounts[4] +
                        summaryStats.gradeCounts[3]) /
                        students.length) *
                        100
                    )}
                    %
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('O‘zlashtirish', 'Успеваемость')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                  <div className="tabular-nums text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {Math.round(
                      ((summaryStats.gradeCounts[5] + summaryStats.gradeCounts[4]) /
                        students.length) *
                        100
                    )}
                    %
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">
                    {tr('Sifat', 'Качество')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f5f4fd] p-3 text-center dark:bg-[#221e40]">
                  <div className="tabular-nums text-sm font-extrabold text-[#16123a] dark:text-[#ecebff]">
                    {summaryStats.gradeCounts[5]} / {summaryStats.gradeCounts[4]} /{' '}
                    {summaryStats.gradeCounts[3]} / {summaryStats.gradeCounts[2]}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8a87a6]">5 · 4 · 3 · 2</div>
                </div>
              </div>
            )}

            <p className="mt-3 text-xs text-[#8a87a6]">
              {tr(
                `Baho chegarasi: «5» — ${data.th[0]}% dan, «4» — ${data.th[1]}% dan, «3» — ${data.th[2]}% dan, qolgani «2».`,
                `Пороги оценок: «5» — от ${data.th[0]}%, «4» — от ${data.th[1]}%, «3» — от ${data.th[2]}%, ниже — «2».`
              )}
            </p>
          </div>

          {/* CHSB Xulosa matni */}
          {isChsb && (
            <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                    {tr('Xulosa matni', 'Текст вывода')}
                  </h3>
                  <p className="text-xs text-[#8a87a6]">
                    {tr(
                      'PDF hisobot uchun · Bo‘sh qoldirsangiz natijalarga qarab avtomatik yoziladi',
                      'Для PDF отчёта · Если оставить пустым, текст сформируется автоматически'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateMetaField('note', generateChsbAutoNote(data))}
                  className="rounded-xl border border-[#ecebf3] px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-[#f5f4fd] dark:border-[#2b2750] dark:text-[#8079ff]"
                >
                  {tr('Avtomatik to‘ldirish', 'Заполнить автоматически')}
                </button>
              </div>
              <textarea
                rows={3}
                value={data.modes.chsb.note}
                onChange={(e) => updateMetaField('note', e.target.value)}
                placeholder={
                  generateChsbAutoNote(data) ||
                  tr(
                    'Bo‘sh qoldirsangiz, tahlil matni natijalarga qarab avtomatik yoziladi',
                    'Если оставить пустым, текст анализа сформируется автоматически'
                  )
                }
                className="w-full rounded-xl border border-[#ecebf3] bg-white p-3 text-sm text-[#16123a] outline-none focus:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
              />
            </div>
          )}

          {/* Class History Strip for active class & mode */}
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#4f46e5] dark:bg-indigo-950/60 dark:text-[#8079ff]">
                  <History className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                    {getClassName(data, lang)} —{' '}
                    {tr(
                      `saqlangan ${mode.toUpperCase()} tarixi`,
                      `сохранённая история ${mode.toUpperCase()}`
                    )}
                  </h3>
                  <p className="text-xs text-[#8a87a6]">
                    {tr(
                      'Saqlangan yoki eksport qilingan nazorat ishlari sinf tarixida turadi',
                      'Сохранённые или экспортированные работы хранятся в истории класса'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenHistory}
                className="rounded-xl bg-[#f5f4fd] px-3 py-1.5 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
              >
                {tr('Barcha tarix', 'Вся история')} ({(data.history || []).length})
              </button>
            </div>

            {classHistory.length === 0 ? (
              <p className="text-xs text-[#8a87a6]">
                {tr(
                  `Hozircha bu sinfda saqlangan ${mode.toUpperCase()} yo‘q. Yuqoridagi «Sinf tarixiga saqlash» tugmasini bosing yoki PDF/Excel yuklab oling.`,
                  `Пока в этом классе нет сохранённых ${mode.toUpperCase()}. Нажмите «Сохранить в историю» выше или скачайте PDF/Excel.`
                )}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {classHistory.slice(0, 6).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onOpenHistoryEntry(entry)}
                    className="rounded-xl border border-[#ecebf3] bg-[#faf9ff] p-3 text-left transition-colors hover:border-[#4f46e5] dark:border-[#2b2750] dark:bg-[#221e40]/60"
                  >
                    <div className="truncate text-xs font-extrabold text-[#16123a] dark:text-[#ecebff]">
                      {entry.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#8a87a6]">
                      {tQuarter(entry.quarter)} · {entry.date} · {entry.studentCount}{' '}
                      {tr('o‘quvchi', 'уч.')}
                    </div>
                    <div className="mt-1 tabular-nums text-[11px] font-bold text-[#4f46e5] dark:text-[#8079ff]">
                      {tr('O‘rtacha', 'Средний')}: {entry.avgPercent}% ·{' '}
                      {tr('Sifat', 'Качество')}: {entry.sifatPercent}%
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DIAGNOSTIKA TABLE & CHART */}
      {isDiag && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#16123a] dark:text-[#ecebff]">
                    {tr('Diagnostika jadvali', 'Таблица диагностики')}
                  </h3>
                  <p className="text-xs text-[#8a87a6]">
                    {tr(
                      'BSB va CHSB natijalari bitta jadvalda va diagrammada',
                      'Результаты BSB и CHSB в одной таблице и диаграмме'
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-[#ecebf3] pb-4 dark:border-[#2b2750]">
              <button
                type="button"
                disabled={!!busyExport}
                onClick={() => runExport('dg-pdf', () => exportDiagnostikaPdf(data))}
                className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4338ca] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {busyExport === 'dg-pdf'
                  ? tr('Tayyorlanmoqda...', 'Формируется...')
                  : tr('PDF (Diagnostika)', 'PDF (Диагностика)')}
              </button>
              <button
                type="button"
                disabled={!!busyExport}
                onClick={() => runExport('dg-xl', () => exportDiagnostikaExcel(data))}
                className="inline-flex items-center gap-2 rounded-xl border border-[#ecebf3] bg-white px-3.5 py-2 text-xs font-bold text-[#16123a] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:bg-[#221e40] dark:text-[#ecebff]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                {tr('Excel (jadval)', 'Excel (таблица)')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (data.modes.dg.cols.length >= 6) {
                    onToast(tr('Ko‘pi bilan 6 ta ustun', 'Не более 6 столбцов'));
                    return;
                  }
                  onUpdateData((prev) => {
                    const next = structuredClone(prev);
                    const bsbCnt = next.modes.dg.cols.filter((c) => /bsb/i.test(c.name)).length;
                    next.modes.dg.cols.push({
                      name: `BSB-${bsbCnt + 1}`,
                      date: '',
                      max: 25,
                      v: {},
                    });
                    return next;
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3f2fb] px-3.5 py-2 text-xs font-bold text-[#4f46e5] hover:bg-indigo-100 dark:bg-[#221e40] dark:text-[#8079ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr('Ustun qo‘shish', 'Добавить столбец')}
              </button>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onAskConfirm(
                      tr(
                        'Diagnostikadagi barcha ballar tozalansinmi?',
                        'Очистить все баллы в Диагностике?'
                      ),
                      () => {
                        onUpdateData((prev) => {
                          const next = structuredClone(prev);
                          next.modes.dg.cols.forEach((c) => (c.v = {}));
                          return next;
                        });
                        onToast(tr('Ballar tozalandi', 'Баллы очищены'));
                      },
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] px-3 py-2 text-xs font-semibold text-[#5d5a78] hover:bg-[#f3f2fb] dark:border-[#2b2750] dark:text-[#bbb8d6]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  {tr('Ballarni tozalash', 'Очистить баллы')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskConfirm(
                      tr(
                        'Diagnostikadagi barcha o‘quvchilar, ustunlar va ballar o‘chirilsinmi?',
                        'Удалить всех учеников, столбцы и баллы в Диагностике?'
                      ),
                      () => {
                        onUpdateData((prev) => {
                          const next = structuredClone(prev);
                          next.lists.dg = [];
                          next.modes.dg.cols = [];
                          return next;
                        });
                        onToast(tr('Jadval tozalandi', 'Таблица очищена'));
                      },
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {tr('Jadvalni tozalash', 'Очистить таблицу')}
                </button>
              </div>
            </div>

            <div className="mb-4 flex items-start gap-2 rounded-xl bg-[#f5f4fd] p-3 text-xs text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4f46e5]" />
              <span>
                {tr(
                  'Har ustunda: nom (BSB-1, BSB-2, CHSB…), sana (masalan 27.09) va maksimal ball. «⬇ olish» tugmasi joriy BSB yoki CHSB natijalarini shu ustunga yuklaydi.',
                  'В каждом столбце: название (BSB-1, BSB-2, CHSB…), дата (например 27.09) и макс. балл. Кнопка «⬇ взять» загружает текущие результаты BSB или CHSB.'
                )}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#ecebf3] dark:border-[#2b2750]">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-[#f5f4fd] text-xs font-bold text-[#5d5a78] dark:bg-[#221e40] dark:text-[#bbb8d6]">
                    <th className="w-10 border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]">
                      №
                    </th>
                    <th className="min-w-[200px] border-b border-r border-[#ecebf3] px-3 py-2 text-left dark:border-[#2b2750]">
                      <div>{tr('O‘QUVCHI F.I.SH.', 'Ф.И.О. УЧЕНИКА')}</div>
                      <div className="mt-1 space-y-1 text-[10px] font-semibold text-[#8a87a6]">
                        <div>{tr('Nomi', 'Название')}</div>
                        <div>{tr('Sana', 'Дата')}</div>
                        <div>{tr('Max ball', 'Макс. балл')}</div>
                      </div>
                    </th>
                    {data.modes.dg.cols.map((c, ci) => (
                      <th
                        key={ci}
                        className="min-w-[105px] border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]"
                      >
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={c.name}
                            onChange={(e) => {
                              const v = e.target.value;
                              onUpdateData((prev) => {
                                const next = structuredClone(prev);
                                next.modes.dg.cols[ci].name = v;
                                return next;
                              });
                            }}
                            placeholder="BSB-1"
                            className="w-full rounded-md border border-[#ecebf3] bg-white px-2 py-1 text-center text-xs font-bold text-[#16123a] outline-none dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                          />
                          <input
                            type="text"
                            value={c.date}
                            onChange={(e) => {
                              const v = e.target.value;
                              onUpdateData((prev) => {
                                const next = structuredClone(prev);
                                next.modes.dg.cols[ci].date = v;
                                return next;
                              });
                            }}
                            placeholder="27.09"
                            className="w-full rounded-md border border-[#ecebf3] bg-white px-2 py-1 text-center text-xs font-medium text-[#16123a] outline-none dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={c.max || ''}
                            onChange={(e) => {
                              const num = parseFloat(e.target.value.replace(',', '.'));
                              onUpdateData((prev) => {
                                const next = structuredClone(prev);
                                next.modes.dg.cols[ci].max = num > 0 ? num : 0;
                                return next;
                              });
                            }}
                            placeholder="Max"
                            className="w-full rounded-md border border-[#ecebf3] bg-white px-2 py-1 text-center font-mono text-xs font-bold tabular-nums text-[#16123a] outline-none dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
                          />
                          <div className="flex items-center justify-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleDiagImportFromMode(ci)}
                              className="text-[11px] font-bold text-[#4f46e5] hover:underline dark:text-[#8079ff]"
                            >
                              {tr('⬇ olish', '⬇ взять')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAskConfirm(
                                  tr(
                                    `«${c.name || 'Ustun'}» ustuni o‘chirilsinmi?`,
                                    `Удалить столбец «${c.name || 'Столбец'}»?`
                                  ),
                                  () => {
                                    onUpdateData((prev) => {
                                      const next = structuredClone(prev);
                                      next.modes.dg.cols.splice(ci, 1);
                                      return next;
                                    });
                                  },
                                  true
                                )
                              }
                              title={tr("Ustunni o'chirish", 'Удалить столбец')}
                              className="text-[#8a87a6] hover:text-rose-600"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      </th>
                    ))}
                    <th className="w-16 border-b border-r border-[#ecebf3] p-2 text-center dark:border-[#2b2750]">
                      {tr('JAMI', 'ИТОГО')}
                    </th>
                    <th className="w-10 border-b border-[#ecebf3] p-2 text-center dark:border-[#2b2750]" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ecebf3] dark:divide-[#2b2750]">
                  {students.length === 0 ? (
                    <tr>
                      <td
                        colSpan={data.modes.dg.cols.length + 4}
                        className="py-8 text-center text-xs font-medium text-[#8a87a6]"
                      >
                        {tr(
                          'O‘quvchilar yo‘q. Yuqoridagi «O‘quvchilar ro‘yxati» bo‘limidan qo‘shing.',
                          'Учеников нет. Добавьте их в разделе «Список учеников» выше.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    students.map((st, r) => {
                      const totVal = dgTotal(data, st.id);
                      return (
                        <tr
                          key={st.id}
                          className="hover:bg-[#f5f4fd]/70 dark:hover:bg-[#221e40]/50"
                        >
                          <td className="border-r border-[#ecebf3] px-2 py-1.5 text-center font-mono text-xs text-[#8a87a6] tabular-nums dark:border-[#2b2750]">
                            {r + 1}
                          </td>
                          <td className="border-r border-[#ecebf3] px-3 py-1.5 font-semibold text-[#16123a] dark:border-[#2b2750] dark:text-[#ecebff]">
                            {st.name}
                          </td>
                          {data.modes.dg.cols.map((col, ci) => {
                            const val = col.v[st.id];
                            return (
                              <td
                                key={ci}
                                className="border-r border-[#ecebf3] p-1 text-center dark:border-[#2b2750]"
                              >
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  data-grid={`dg-${r}-${ci}`}
                                  value={val == null ? '' : val}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onKeyDown={(e) => handleGridKeyDown(e, r, ci, 'dg')}
                                  onChange={(e) => {
                                    const clean = e.target.value
                                      .replace(',', '.')
                                      .replace(/[^0-9.]/g, '');
                                    onUpdateData((prev) => {
                                      const next = structuredClone(prev);
                                      const targetCol = next.modes.dg.cols[ci];
                                      if (clean === '') {
                                        delete targetCol.v[st.id];
                                      } else {
                                        let num = parseFloat(clean);
                                        if (isNaN(num)) {
                                          delete targetCol.v[st.id];
                                        } else {
                                          if (targetCol.max > 0 && num > targetCol.max) {
                                            num = targetCol.max;
                                          }
                                          targetCol.v[st.id] = num;
                                        }
                                      }
                                      return next;
                                    });
                                  }}
                                  className="w-16 rounded-lg border border-transparent bg-transparent py-1 text-center font-mono text-sm font-bold tabular-nums text-[#16123a] outline-none focus:border-[#4f46e5] focus:bg-white dark:text-[#ecebff] dark:focus:bg-[#18152f]"
                                />
                              </td>
                            );
                          })}
                          <td className="border-r border-[#ecebf3] px-2 py-1.5 text-center font-mono font-extrabold tabular-nums text-[#16123a] dark:border-[#2b2750] dark:text-[#ecebff]">
                            {totVal == null ? '' : fmtMax(totVal)}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveStudent(r)}
                              title={tr("O'chirish", 'Удалить')}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8a87a6] hover:bg-rose-50 hover:text-rose-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {diagChartSvg && (
            <div className="rounded-2xl border border-[#ecebf3] bg-white p-5 dark:border-[#2b2750] dark:bg-[#18152f]">
              <h4 className="mb-3 text-sm font-bold text-[#16123a] dark:text-[#ecebff]">
                {tr(
                  'Diagnostika diagrammasi (PDF ko‘rinishi)',
                  'Диаграмма диагностики (вид для PDF)'
                )}
              </h4>
              <div
                className="overflow-x-auto rounded-xl border border-[#ecebf3] bg-white p-3"
                dangerouslySetInnerHTML={{ __html: diagChartSvg }}
              />
            </div>
          )}
        </div>
      )}

      {/* Wizard Step Navigation Footer */}
      {!isDiag && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={step <= 1}
            onClick={() => onStepChange(step - 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#ecebf3] bg-white px-4 py-2.5 text-sm font-bold text-[#16123a] transition-colors hover:bg-[#f3f2fb] disabled:opacity-40 dark:border-[#2b2750] dark:bg-[#18152f] dark:text-[#ecebff]"
          >
            <ChevronLeft className="h-4 w-4" />
            {tr('Orqaga', 'Назад')}
          </button>
          {step < 4 && (
            <button
              type="button"
              onClick={() => onStepChange(step + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4f46e5] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#4338ca]"
            >
              {tr('Keyingi qadam', 'Следующий шаг')}
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
