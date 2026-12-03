export type GlyphId = 1 | 2 | 3 | 4 | 5;

export interface GlyphDefinition {
  id: GlyphId;
  name: 'Circle' | 'Triangle' | 'Diamond' | 'Hexagon' | 'Cross';
  weight: number;
  key: string;
}

export const GLYPHS: Record<GlyphId, GlyphDefinition> = {
  1: { id: 1, name: 'Circle', weight: 1, key: '1' },
  2: { id: 2, name: 'Triangle', weight: 2, key: '2' },
  3: { id: 3, name: 'Diamond', weight: 3, key: '3' },
  4: { id: 4, name: 'Hexagon', weight: 4, key: '4' },
  5: { id: 5, name: 'Cross', weight: 5, key: '5' },
};

export type InequalityOp = '<' | '>';

export interface HorizontalEdge {
  row: number;
  col: number; // between (row, col) and (row, col + 1)
  op: InequalityOp;
}

export interface VerticalEdge {
  row: number; // between (row, col) and (row + 1, col)
  col: number;
  op: InequalityOp;
}

export interface DiagonalEdge {
  row: number; // between (row, col) and (row + 1, col + 1)
  col: number;
  relation: '=' | '<>';
}

export type LineClueInput =
  | { kind: 'prefixSum'; sum: number }
  | { kind: 'outerSum'; sum: number }
  | { kind: 'centerParity'; index: number; parity: 'odd' | 'even' };

export type LineClue = LineClueInput & { label: string };

export interface CipherPuzzle {
  id: string;
  puzzleNumber: number;
  mode: 'daily' | 'archive' | 'practice';
  dateKey?: string;
  size: 4 | 5;
  anchors: number[][];
  solution: number[][];
  hEdges: HorizontalEdge[];
  vEdges: VerticalEdge[];
  diagEdges: DiagonalEdge[];
  rowClues: Array<LineClue | null>;
  colClues: Array<LineClue | null>;
  mainDiagonalDistinct: true;
  difficultyLabel: string;
}

export interface CellConflict {
  row: number;
  col: number;
  rule: string;
}

export interface ValidationResult {
  isComplete: boolean;
  isSolved: boolean;
  conflicts: CellConflict[];
  conflictKeys: string[];
  rowSatisfied: boolean[];
  colSatisfied: boolean[];
  diagSatisfied: boolean;
}

export interface SmartHint {
  row: number;
  col: number;
  value: number;
  ruleType:
    | 'conflict'
    | 'naked-single'
    | 'hidden-single'
    | 'edge-constraint'
    | 'algebraic-clue'
    | 'diagonal-rule'
    | 'deduction-chain';
  title: string;
  explanation: string;
  relatedCells: Array<{ row: number; col: number }>;
}

const EPOCH_UTC_MS = Date.UTC(2026, 10, 1); // 2026-11-01 -> #1

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getPrevUtcDateKey(dateKey: string, daysBack = 1): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - daysBack));
  return dt.toISOString().slice(0, 10);
}

export function getRecentUtcDateKeys(count = 7, fromDateKey = getUtcDateKey()): string[] {
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    keys.push(getPrevUtcDateKey(fromDateKey, i));
  }
  return keys;
}

export function getPuzzleNumberForDate(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const targetMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((targetMs - EPOCH_UTC_MS) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createEmptyGrid(size: number): number[][] {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

export function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

function generateDiagonalLatinSquare(size: 4 | 5, rng: () => number): number[][] {
  const grid = createEmptyGrid(size);
  const rowMask = Array(size).fill(0);
  const colMask = Array(size).fill(0);
  let diagMask = 0;

  const values = Array.from({ length: size }, (_, i) => i + 1);

  function backtrack(idx: number): boolean {
    if (idx === size * size) return true;
    const r = Math.floor(idx / size);
    const c = idx % size;
    const used = rowMask[r] | colMask[c] | (r === c ? diagMask : 0);
    const candidates = shuffleWithRng(values, rng);

    for (const v of candidates) {
      const bit = 1 << v;
      if ((used & bit) !== 0) continue;
      grid[r][c] = v;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      if (r === c) diagMask |= bit;

      if (backtrack(idx + 1)) return true;

      grid[r][c] = 0;
      rowMask[r] &= ~bit;
      colMask[c] &= ~bit;
      if (r === c) diagMask &= ~bit;
    }
    return false;
  }

  backtrack(0);
  return grid;
}

function formatRowClue(clue: LineClueInput): LineClue {
  if (clue.kind === 'prefixSum') {
    return { ...clue, label: `C1+C2=${clue.sum}` };
  }
  if (clue.kind === 'outerSum') {
    return { ...clue, label: `C1+End=${clue.sum}` };
  }
  return {
    ...clue,
    label: `C${clue.index + 1}:${clue.parity === 'odd' ? 'Odd' : 'Even'}`,
  };
}

function formatColClue(clue: LineClueInput): LineClue {
  if (clue.kind === 'prefixSum') {
    return { ...clue, label: `R1+R2=${clue.sum}` };
  }
  if (clue.kind === 'outerSum') {
    return { ...clue, label: `R1+End=${clue.sum}` };
  }
  return {
    ...clue,
    label: `R${clue.index + 1}:${clue.parity === 'odd' ? 'Odd' : 'Even'}`,
  };
}

function checkLineClueOnArray(line: number[], clue: LineClue | null, size: number): boolean {
  if (!clue) return true;
  if (clue.kind === 'prefixSum') {
    const a = line[0];
    const b = line[1];
    if (a !== 0 && b !== 0) return a + b === clue.sum;
    if (a !== 0) {
      const need = clue.sum - a;
      return need >= 1 && need <= size && need !== a;
    }
    if (b !== 0) {
      const need = clue.sum - b;
      return need >= 1 && need <= size && need !== b;
    }
    return true;
  }
  if (clue.kind === 'outerSum') {
    const a = line[0];
    const b = line[size - 1];
    if (a !== 0 && b !== 0) return a + b === clue.sum;
    if (a !== 0) {
      const need = clue.sum - a;
      return need >= 1 && need <= size && need !== a;
    }
    if (b !== 0) {
      const need = clue.sum - b;
      return need >= 1 && need <= size && need !== b;
    }
    return true;
  }
  const mid = line[clue.index];
  if (mid === 0) return true;
  return clue.parity === 'odd' ? mid % 2 === 1 : mid % 2 === 0;
}

export function getCandidatesForCell(
  puzzle: Pick<
    CipherPuzzle,
    'size' | 'anchors' | 'hEdges' | 'vEdges' | 'diagEdges' | 'rowClues' | 'colClues'
  >,
  board: number[][],
  row: number,
  col: number
): number[] {
  const size = puzzle.size;
  if (puzzle.anchors[row][col] !== 0) {
    return [puzzle.anchors[row][col]];
  }

  const used = new Set<number>();
  for (let c = 0; c < size; c++) {
    if (c !== col && board[row][c] !== 0) used.add(board[row][c]);
  }
  for (let r = 0; r < size; r++) {
    if (r !== row && board[r][col] !== 0) used.add(board[r][col]);
  }
  if (row === col) {
    for (let i = 0; i < size; i++) {
      if (i !== row && board[i][i] !== 0) used.add(board[i][i]);
    }
  }

  let minVal = 1;
  let maxVal: number = size;

  for (const edge of puzzle.hEdges) {
    if (edge.row === row && edge.col === col) {
      const right = board[row][col + 1];
      if (edge.op === '<') {
        maxVal = Math.min(maxVal, right !== 0 ? right - 1 : size - 1);
      } else {
        minVal = Math.max(minVal, right !== 0 ? right + 1 : 2);
      }
    } else if (edge.row === row && edge.col === col - 1) {
      const left = board[row][col - 1];
      if (edge.op === '<') {
        minVal = Math.max(minVal, left !== 0 ? left + 1 : 2);
      } else {
        maxVal = Math.min(maxVal, left !== 0 ? left - 1 : size - 1);
      }
    }
  }

  for (const edge of puzzle.vEdges) {
    if (edge.row === row && edge.col === col) {
      const bottom = board[row + 1][col];
      if (edge.op === '<') {
        maxVal = Math.min(maxVal, bottom !== 0 ? bottom - 1 : size - 1);
      } else {
        minVal = Math.max(minVal, bottom !== 0 ? bottom + 1 : 2);
      }
    } else if (edge.row === row - 1 && edge.col === col) {
      const top = board[row - 1][col];
      if (edge.op === '<') {
        minVal = Math.max(minVal, top !== 0 ? top + 1 : 2);
      } else {
        maxVal = Math.min(maxVal, top !== 0 ? top - 1 : size - 1);
      }
    }
  }

  const out: number[] = [];
  for (let v = minVal; v <= maxVal; v++) {
    if (used.has(v)) continue;

    // Diagonal edge check
    let diagOk = true;
    for (const de of puzzle.diagEdges) {
      if (de.row === row && de.col === col) {
        const partner = board[row + 1][col + 1];
        if (partner !== 0) {
          if (de.relation === '=' && partner !== v) diagOk = false;
          if (de.relation === '<>' && partner === v) diagOk = false;
        }
      } else if (de.row === row - 1 && de.col === col - 1) {
        const partner = board[row - 1][col - 1];
        if (partner !== 0) {
          if (de.relation === '=' && partner !== v) diagOk = false;
          if (de.relation === '<>' && partner === v) diagOk = false;
        }
      }
    }
    if (!diagOk) continue;

    // Algebraic row & col clue check
    const rClue = puzzle.rowClues[row];
    if (rClue) {
      const rowCopy = [...board[row]];
      rowCopy[col] = v;
      if (!checkLineClueOnArray(rowCopy, rClue, size)) continue;
    }

    const cClue = puzzle.colClues[col];
    if (cClue) {
      const colArr = Array.from({ length: size }, (_, r) => (r === row ? v : board[r][col]));
      if (!checkLineClueOnArray(colArr, cClue, size)) continue;
    }

    out.push(v);
  }

  return out;
}

export function countSolutions(
  puzzle: Pick<
    CipherPuzzle,
    'size' | 'anchors' | 'hEdges' | 'vEdges' | 'diagEdges' | 'rowClues' | 'colClues'
  >,
  limit = 2,
  initialBoard?: number[][]
): number {
  const size = puzzle.size;
  const board = initialBoard ? cloneGrid(initialBoard) : cloneGrid(puzzle.anchors);
  let solutions = 0;

  function search(): void {
    if (solutions >= limit) return;

    let bestR = -1;
    let bestC = -1;
    let bestCands: number[] | null = null;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c] !== 0) continue;
        const cands = getCandidatesForCell(puzzle, board, r, c);
        if (cands.length === 0) return;
        if (bestCands === null || cands.length < bestCands.length) {
          bestR = r;
          bestC = c;
          bestCands = cands;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }

    if (bestR === -1 || bestCands === null) {
      solutions++;
      return;
    }

    for (const v of bestCands) {
      board[bestR][bestC] = v;
      search();
      board[bestR][bestC] = 0;
      if (solutions >= limit) return;
    }
  }

  search();
  return solutions;
}

export function solvePuzzle(
  puzzle: Pick<
    CipherPuzzle,
    'size' | 'anchors' | 'hEdges' | 'vEdges' | 'diagEdges' | 'rowClues' | 'colClues'
  >
): number[][] | null {
  const size = puzzle.size;
  const board = cloneGrid(puzzle.anchors);

  function search(): boolean {
    let bestR = -1;
    let bestC = -1;
    let bestCands: number[] | null = null;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c] !== 0) continue;
        const cands = getCandidatesForCell(puzzle, board, r, c);
        if (cands.length === 0) return false;
        if (bestCands === null || cands.length < bestCands.length) {
          bestR = r;
          bestC = c;
          bestCands = cands;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }

    if (bestR === -1 || bestCands === null) return true;

    for (const v of bestCands) {
      board[bestR][bestC] = v;
      if (search()) return true;
      board[bestR][bestC] = 0;
    }
    return false;
  }

  return search() ? board : null;
}

function buildPuzzleFromSeed(params: {
  id: string;
  puzzleNumber: number;
  mode: 'daily' | 'archive' | 'practice';
  dateKey?: string;
  size: 4 | 5;
  seedKey: string;
}): CipherPuzzle {
  const { id, puzzleNumber, mode, dateKey, size, seedKey } = params;
  const rng = createRng(seedKey);
  const solution = generateDiagonalLatinSquare(size, rng);
  const anchors = createEmptyGrid(size);

  // Pick initial anchor coordinates spread across the board
  const allCoords: Array<[number, number]> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      allCoords.push([r, c]);
    }
  }
  const shuffledCoords = shuffleWithRng(allCoords, rng);
  const minAnchors = size === 5 ? 3 : 2;
  const startAnchors = size === 5 ? 4 : 3;
  let anchorCount = 0;
  for (let i = 0; i < startAnchors; i++) {
    const [r, c] = shuffledCoords[i];
    anchors[r][c] = solution[r][c];
    anchorCount++;
  }

  // Generate candidate horizontal and vertical inequality edges
  const allHEdges: HorizontalEdge[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size - 1; c++) {
      allHEdges.push({
        row: r,
        col: c,
        op: solution[r][c] < solution[r][c + 1] ? '<' : '>',
      });
    }
  }
  const allVEdges: VerticalEdge[] = [];
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size; c++) {
      allVEdges.push({
        row: r,
        col: c,
        op: solution[r][c] < solution[r + 1][c] ? '<' : '>',
      });
    }
  }

  // Find diagonal equal pairs (=) and select 1-2 <> diagonal edges
  const equalDiagPairs: DiagonalEdge[] = [];
  const diffDiagPairs: DiagonalEdge[] = [];
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      if (solution[r][c] === solution[r + 1][c + 1]) {
        equalDiagPairs.push({ row: r, col: c, relation: '=' });
      } else {
        diffDiagPairs.push({ row: r, col: c, relation: '<>' });
      }
    }
  }

  const hShuffled = shuffleWithRng(allHEdges, rng);
  const vShuffled = shuffleWithRng(allVEdges, rng);

  const hEdges: HorizontalEdge[] = hShuffled.slice(0, size === 5 ? 5 : 3);
  const vEdges: VerticalEdge[] = vShuffled.slice(0, size === 5 ? 5 : 3);
  const diagEdges: DiagonalEdge[] = [
    ...shuffleWithRng(equalDiagPairs, rng).slice(0, 2),
    ...shuffleWithRng(diffDiagPairs, rng).slice(0, 1),
  ];

  // Build rich row and column algebraic clues
  const centerIdx = Math.floor(size / 2);
  const rowClues: Array<LineClue | null> = Array.from({ length: size }, (_, r) => {
    const roll = r % 3;
    if (roll === 0) {
      return formatRowClue({ kind: 'prefixSum', sum: solution[r][0] + solution[r][1] });
    }
    if (roll === 1) {
      return formatRowClue({ kind: 'outerSum', sum: solution[r][0] + solution[r][size - 1] });
    }
    return formatRowClue({
      kind: 'centerParity',
      index: centerIdx,
      parity: solution[r][centerIdx] % 2 === 1 ? 'odd' : 'even',
    });
  });

  const colClues: Array<LineClue | null> = Array.from({ length: size }, (_, c) => {
    const roll = (c + 1) % 3;
    if (roll === 0) {
      return formatColClue({ kind: 'prefixSum', sum: solution[0][c] + solution[1][c] });
    }
    if (roll === 1) {
      return formatColClue({ kind: 'outerSum', sum: solution[0][c] + solution[size - 1][c] });
    }
    return formatColClue({
      kind: 'centerParity',
      index: centerIdx,
      parity: solution[centerIdx][c] % 2 === 1 ? 'odd' : 'even',
    });
  });

  const puzzle: CipherPuzzle = {
    id,
    puzzleNumber,
    mode,
    dateKey,
    size,
    anchors,
    solution,
    hEdges,
    vEdges,
    diagEdges,
    rowClues,
    colClues,
    mainDiagonalDistinct: true,
    difficultyLabel: size === 5 ? 'Standard 5×5' : 'Practice 4×4',
  };

  // Ensure uniqueness: if more than 1 solution, add remaining inequality edges, then anchors
  let hExtraIdx = size === 5 ? 5 : 3;
  let vExtraIdx = size === 5 ? 5 : 3;
  while (countSolutions(puzzle, 2) > 1 && (hExtraIdx < hShuffled.length || vExtraIdx < vShuffled.length)) {
    if (hExtraIdx < hShuffled.length) {
      puzzle.hEdges.push(hShuffled[hExtraIdx++]);
    }
    if (countSolutions(puzzle, 2) === 1) break;
    if (vExtraIdx < vShuffled.length) {
      puzzle.vEdges.push(vShuffled[vExtraIdx++]);
    }
  }

  let anchorIdx = startAnchors;
  while (countSolutions(puzzle, 2) > 1 && anchorIdx < shuffledCoords.length) {
    const [r, c] = shuffledCoords[anchorIdx++];
    if (puzzle.anchors[r][c] === 0) {
      puzzle.anchors[r][c] = solution[r][c];
      anchorCount++;
    }
  }

  // Light pruning pass to keep puzzle non-trivial while preserving clue variety & uniqueness
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (anchorCount <= minAnchors) break;
      if (puzzle.anchors[r][c] !== 0) {
        const saved = puzzle.anchors[r][c];
        puzzle.anchors[r][c] = 0;
        if (countSolutions(puzzle, 2) === 1) {
          anchorCount--;
        } else {
          puzzle.anchors[r][c] = saved;
        }
      }
    }
  }

  // Prune redundant edges down to a crisp count (keeping at least 3 H + 3 V for 5x5)
  const minH = size === 5 ? 3 : 2;
  for (let i = puzzle.hEdges.length - 1; i >= 0 && puzzle.hEdges.length > minH; i--) {
    const [removed] = puzzle.hEdges.splice(i, 1);
    if (countSolutions(puzzle, 2) !== 1) {
      puzzle.hEdges.splice(i, 0, removed);
    }
  }
  const minV = size === 5 ? 3 : 2;
  for (let i = puzzle.vEdges.length - 1; i >= 0 && puzzle.vEdges.length > minV; i--) {
    const [removed] = puzzle.vEdges.splice(i, 1);
    if (countSolutions(puzzle, 2) !== 1) {
      puzzle.vEdges.splice(i, 0, removed);
    }
  }

  // Keep at least 3 row clues and 3 col clues for algebraic deduction richness
  let activeRowClues = puzzle.rowClues.filter(Boolean).length;
  for (let r = size - 1; r >= 0 && activeRowClues > 3; r--) {
    const saved = puzzle.rowClues[r];
    if (!saved) continue;
    puzzle.rowClues[r] = null;
    if (countSolutions(puzzle, 2) === 1) {
      activeRowClues--;
    } else {
      puzzle.rowClues[r] = saved;
    }
  }
  let activeColClues = puzzle.colClues.filter(Boolean).length;
  for (let c = size - 1; c >= 0 && activeColClues > 3; c--) {
    const saved = puzzle.colClues[c];
    if (!saved) continue;
    puzzle.colClues[c] = null;
    if (countSolutions(puzzle, 2) === 1) {
      activeColClues--;
    } else {
      puzzle.colClues[c] = saved;
    }
  }

  return puzzle;
}

export function generateDailyPuzzle(dateKey: string = getUtcDateKey()): CipherPuzzle {
  const puzzleNumber = getPuzzleNumberForDate(dateKey);
  return buildPuzzleFromSeed({
    id: `daily-${dateKey}`,
    puzzleNumber,
    mode: dateKey === getUtcDateKey() ? 'daily' : 'archive',
    dateKey,
    size: 5,
    seedKey: `ciphergrid-daily-v1:${dateKey}`,
  });
}

export function generatePracticePuzzle(size: 4 | 5, seedNumber: number): CipherPuzzle {
  const cleanSeed = Math.max(1, Math.floor(seedNumber));
  return buildPuzzleFromSeed({
    id: `practice-${size}x${size}-${cleanSeed}`,
    puzzleNumber: cleanSeed,
    mode: 'practice',
    size,
    seedKey: `ciphergrid-practice-v1:${size}x${size}:${cleanSeed}`,
  });
}

export function validateBoard(puzzle: CipherPuzzle, board: number[][]): ValidationResult {
  const size = puzzle.size;
  const conflicts: CellConflict[] = [];
  const conflictSet = new Set<string>();

  const addConflict = (row: number, col: number, rule: string) => {
    conflicts.push({ row, col, rule });
    conflictSet.add(`${row},${col}`);
  };

  // Row duplicates
  for (let r = 0; r < size; r++) {
    const seen = new Map<number, number[]>();
    for (let c = 0; c < size; c++) {
      const v = board[r][c];
      if (v === 0) continue;
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v)!.push(c);
    }
    for (const [v, cols] of seen.entries()) {
      if (cols.length > 1) {
        for (const c of cols) {
          addConflict(r, c, `Row ${r + 1} has duplicate ${GLYPHS[v as GlyphId].name}`);
        }
      }
    }
  }

  // Column duplicates
  for (let c = 0; c < size; c++) {
    const seen = new Map<number, number[]>();
    for (let r = 0; r < size; r++) {
      const v = board[r][c];
      if (v === 0) continue;
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v)!.push(r);
    }
    for (const [v, rows] of seen.entries()) {
      if (rows.length > 1) {
        for (const r of rows) {
          addConflict(r, c, `Column ${c + 1} has duplicate ${GLYPHS[v as GlyphId].name}`);
        }
      }
    }
  }

  // Main diagonal duplicates
  const diagSeen = new Map<number, number[]>();
  for (let i = 0; i < size; i++) {
    const v = board[i][i];
    if (v === 0) continue;
    if (!diagSeen.has(v)) diagSeen.set(v, []);
    diagSeen.get(v)!.push(i);
  }
  for (const [v, idxs] of diagSeen.entries()) {
    if (idxs.length > 1) {
      for (const i of idxs) {
        addConflict(i, i, `Main diagonal has duplicate ${GLYPHS[v as GlyphId].name}`);
      }
    }
  }

  // Horizontal inequalities
  for (const e of puzzle.hEdges) {
    const a = board[e.row][e.col];
    const b = board[e.row][e.col + 1];
    if (a !== 0 && b !== 0) {
      const ok = e.op === '<' ? a < b : a > b;
      if (!ok) {
        addConflict(e.row, e.col, `Row ${e.row + 1} inequality ${e.op} violated`);
        addConflict(e.row, e.col + 1, `Row ${e.row + 1} inequality ${e.op} violated`);
      }
    }
  }

  // Vertical inequalities
  for (const e of puzzle.vEdges) {
    const a = board[e.row][e.col];
    const b = board[e.row + 1][e.col];
    if (a !== 0 && b !== 0) {
      const ok = e.op === '<' ? a < b : a > b;
      if (!ok) {
        addConflict(e.row, e.col, `Column ${e.col + 1} inequality ${e.op} violated`);
        addConflict(e.row + 1, e.col, `Column ${e.col + 1} inequality ${e.op} violated`);
      }
    }
  }

  // Diagonal edges (= / <>)
  for (const de of puzzle.diagEdges) {
    const a = board[de.row][de.col];
    const b = board[de.row + 1][de.col + 1];
    if (a !== 0 && b !== 0) {
      const ok = de.relation === '=' ? a === b : a !== b;
      if (!ok) {
        const msg = `Diagonal ${de.relation} rule between R${de.row + 1}C${de.col + 1} and R${de.row + 2}C${de.col + 2} violated`;
        addConflict(de.row, de.col, msg);
        addConflict(de.row + 1, de.col + 1, msg);
      }
    }
  }

  // Row clues
  const rowSatisfied = Array(size).fill(false);
  for (let r = 0; r < size; r++) {
    const clue = puzzle.rowClues[r];
    if (clue && !checkLineClueOnArray(board[r], clue, size)) {
      if (clue.kind === 'prefixSum') {
        addConflict(r, 0, `Row ${r + 1} clue ${clue.label} violated`);
        addConflict(r, 1, `Row ${r + 1} clue ${clue.label} violated`);
      } else if (clue.kind === 'outerSum') {
        addConflict(r, 0, `Row ${r + 1} clue ${clue.label} violated`);
        addConflict(r, size - 1, `Row ${r + 1} clue ${clue.label} violated`);
      } else {
        addConflict(r, clue.index, `Row ${r + 1} clue ${clue.label} violated`);
      }
    }
    const rowFull = board[r].every((v) => v !== 0);
    const rowUnique = new Set(board[r]).size === size;
    const rowHasConflict = Array.from({ length: size }, (_, c) => `${r},${c}`).some((k) =>
      conflictSet.has(k)
    );
    rowSatisfied[r] = rowFull && rowUnique && !rowHasConflict;
  }

  // Column clues
  const colSatisfied = Array(size).fill(false);
  for (let c = 0; c < size; c++) {
    const colArr = Array.from({ length: size }, (_, r) => board[r][c]);
    const clue = puzzle.colClues[c];
    if (clue && !checkLineClueOnArray(colArr, clue, size)) {
      if (clue.kind === 'prefixSum') {
        addConflict(0, c, `Column ${c + 1} clue ${clue.label} violated`);
        addConflict(1, c, `Column ${c + 1} clue ${clue.label} violated`);
      } else if (clue.kind === 'outerSum') {
        addConflict(0, c, `Column ${c + 1} clue ${clue.label} violated`);
        addConflict(size - 1, c, `Column ${c + 1} clue ${clue.label} violated`);
      } else {
        addConflict(clue.index, c, `Column ${c + 1} clue ${clue.label} violated`);
      }
    }
    const colFull = colArr.every((v) => v !== 0);
    const colUnique = new Set(colArr).size === size;
    const colHasConflict = Array.from({ length: size }, (_, r) => `${r},${c}`).some((k) =>
      conflictSet.has(k)
    );
    colSatisfied[c] = colFull && colUnique && !colHasConflict;
  }

  const diagArr = Array.from({ length: size }, (_, i) => board[i][i]);
  const diagSatisfied =
    diagArr.every((v) => v !== 0) &&
    new Set(diagArr).size === size &&
    !Array.from({ length: size }, (_, i) => `${i},${i}`).some((k) => conflictSet.has(k));

  const isComplete = board.every((row) => row.every((v) => v !== 0));
  const isSolved = isComplete && conflicts.length === 0;

  return {
    isComplete,
    isSolved,
    conflicts,
    conflictKeys: Array.from(conflictSet),
    rowSatisfied,
    colSatisfied,
    diagSatisfied,
  };
}

function getBasicLatinCandidates(size: number, board: number[][], row: number, col: number): number[] {
  const used = new Set<number>();
  for (let c = 0; c < size; c++) {
    if (c !== col && board[row][c] !== 0) used.add(board[row][c]);
  }
  for (let r = 0; r < size; r++) {
    if (r !== row && board[r][col] !== 0) used.add(board[r][col]);
  }
  if (row === col) {
    for (let i = 0; i < size; i++) {
      if (i !== row && board[i][i] !== 0) used.add(board[i][i]);
    }
  }
  const res: number[] = [];
  for (let v = 1; v <= size; v++) {
    if (!used.has(v)) res.push(v);
  }
  return res;
}

export function getSmartHint(puzzle: CipherPuzzle, board: number[][]): SmartHint | null {
  const size = puzzle.size;

  // 1. Check if the player has placed any incorrect cell compared to the unique solution
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const placed = board[r][c];
      const expected = puzzle.solution[r][c];
      if (placed !== 0 && placed !== expected) {
        const expectedName = GLYPHS[expected as GlyphId].name;
        const placedName = GLYPHS[placed as GlyphId].name;
        return {
          row: r,
          col: c,
          value: expected,
          ruleType: 'conflict',
          title: `Correction at R${r + 1}C${c + 1}`,
          explanation: `Row ${r + 1} and Column ${c + 1} constraints prevent ${placedName} (${placed}) at R${r + 1}C${c + 1}; replacing it with ${expectedName} (${expected}) restores the unique solution.`,
          relatedCells: [{ row: r, col: c }],
        };
      }
    }
  }

  // 2. Check for Naked Singles & identify which specific rule isolates the value
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== 0) continue;
      const fullCands = getCandidatesForCell(puzzle, board, r, c);
      if (fullCands.length === 1) {
        const val = fullCands[0];
        const gName = GLYPHS[val as GlyphId].name;
        const latinOnly = getBasicLatinCandidates(size, board, r, c);

        if (latinOnly.length === 1) {
          const related: Array<{ row: number; col: number }> = [];
          for (let i = 0; i < size; i++) {
            if (board[r][i] !== 0) related.push({ row: r, col: i });
            if (board[i][c] !== 0) related.push({ row: i, col: c });
          }
          if (r === c) {
            return {
              row: r,
              col: c,
              value: val,
              ruleType: 'diagonal-rule',
              title: `Row, Column & Diagonal elimination at R${r + 1}C${c + 1}`,
              explanation: `Row ${r + 1}, Column ${c + 1}, and the Main Diagonal already block all other glyphs, leaving only ${gName} (${val}).`,
              relatedCells: related,
            };
          }
          return {
            row: r,
            col: c,
            value: val,
            ruleType: 'naked-single',
            title: `Single candidate at R${r + 1}C${c + 1}`,
            explanation: `Row ${r + 1} and Column ${c + 1} already contain every other glyph, leaving ${gName} (${val}) as the only candidate.`,
            relatedCells: related,
          };
        }

        // Check whether algebraic row/col clue isolated it
        const rClue = puzzle.rowClues[r];
        if (rClue) {
          const withoutColClue = getCandidatesForCell(
            { ...puzzle, colClues: Array(size).fill(null) },
            board,
            r,
            c
          );
          if (withoutColClue.length === 1) {
            return {
              row: r,
              col: c,
              value: val,
              ruleType: 'algebraic-clue',
              title: `Row ${r + 1} algebraic rule (${rClue.label})`,
              explanation: `Row ${r + 1} clue ${rClue.label} combined with existing placements in Row ${r + 1} and Column ${c + 1} forces R${r + 1}C${c + 1} to be ${gName} (${val}).`,
              relatedCells: Array.from({ length: size }, (_, i) => ({ row: r, col: i })),
            };
          }
        }

        const cClue = puzzle.colClues[c];
        if (cClue) {
          return {
            row: r,
            col: c,
            value: val,
            ruleType: 'algebraic-clue',
            title: `Column ${c + 1} algebraic rule (${cClue.label})`,
            explanation: `Column ${c + 1} clue ${cClue.label} combined with Row ${r + 1} and Column ${c + 1} limits forces R${r + 1}C${c + 1} to be ${gName} (${val}).`,
            relatedCells: Array.from({ length: size }, (_, i) => ({ row: i, col: c })),
          };
        }

        return {
          row: r,
          col: c,
          value: val,
          ruleType: 'edge-constraint',
          title: `Edge constraint at R${r + 1}C${c + 1}`,
          explanation: `Adjacent inequality and diagonal edge constraints alongside Row ${r + 1} and Column ${c + 1} narrow R${r + 1}C${c + 1} strictly to ${gName} (${val}).`,
          relatedCells: [{ row: r, col: c }],
        };
      }
    }
  }

  // 3. Hidden Singles in Rows
  for (let r = 0; r < size; r++) {
    for (let v = 1; v <= size; v++) {
      if (board[r].includes(v)) continue;
      const spots: number[] = [];
      for (let c = 0; c < size; c++) {
        if (board[r][c] === 0 && getCandidatesForCell(puzzle, board, r, c).includes(v)) {
          spots.push(c);
        }
      }
      if (spots.length === 1) {
        const c = spots[0];
        const gName = GLYPHS[v as GlyphId].name;
        return {
          row: r,
          col: c,
          value: v,
          ruleType: 'hidden-single',
          title: `Hidden single in Row ${r + 1}`,
          explanation: `Row ${r + 1} requires ${gName} (${v}), and Column ${c + 1} / edge rules block it from every other open cell in Row ${r + 1} except R${r + 1}C${c + 1}.`,
          relatedCells: Array.from({ length: size }, (_, i) => ({ row: r, col: i })),
        };
      }
    }
  }

  // 4. Hidden Singles in Columns
  for (let c = 0; c < size; c++) {
    const colVals = Array.from({ length: size }, (_, r) => board[r][c]);
    for (let v = 1; v <= size; v++) {
      if (colVals.includes(v)) continue;
      const spots: number[] = [];
      for (let r = 0; r < size; r++) {
        if (board[r][c] === 0 && getCandidatesForCell(puzzle, board, r, c).includes(v)) {
          spots.push(r);
        }
      }
      if (spots.length === 1) {
        const r = spots[0];
        const gName = GLYPHS[v as GlyphId].name;
        return {
          row: r,
          col: c,
          value: v,
          ruleType: 'hidden-single',
          title: `Hidden single in Column ${c + 1}`,
          explanation: `Column ${c + 1} requires ${gName} (${v}), and Row ${r + 1} / edge rules block it from every other open cell in Column ${c + 1} except R${r + 1}C${c + 1}.`,
          relatedCells: Array.from({ length: size }, (_, i) => ({ row: i, col: c })),
        };
      }
    }
  }

  // 5. Hidden Singles on Main Diagonal
  const diagVals = Array.from({ length: size }, (_, i) => board[i][i]);
  for (let v = 1; v <= size; v++) {
    if (diagVals.includes(v)) continue;
    const spots: number[] = [];
    for (let i = 0; i < size; i++) {
      if (board[i][i] === 0 && getCandidatesForCell(puzzle, board, i, i).includes(v)) {
        spots.push(i);
      }
    }
    if (spots.length === 1) {
      const idx = spots[0];
      const gName = GLYPHS[v as GlyphId].name;
      return {
        row: idx,
        col: idx,
        value: v,
        ruleType: 'diagonal-rule',
        title: `Main diagonal deduction at R${idx + 1}C${idx + 1}`,
        explanation: `The Main Diagonal must contain all distinct glyphs, and ${gName} (${v}) can only fit at R${idx + 1}C${idx + 1}.`,
        relatedCells: Array.from({ length: size }, (_, i) => ({ row: i, col: i })),
      };
    }
  }

  // 6. Deduction Chain Lookahead (picks cell with fewest candidates and explains forcing rules)
  let bestR = -1;
  let bestC = -1;
  let bestLen = Infinity;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== 0) continue;
      const cands = getCandidatesForCell(puzzle, board, r, c);
      if (cands.length > 0 && cands.length < bestLen) {
        bestLen = cands.length;
        bestR = r;
        bestC = c;
      }
    }
  }

  if (bestR === -1) return null;

  const forced = puzzle.solution[bestR][bestC];
  const gName = GLYPHS[forced as GlyphId].name;
  const clueParts: string[] = [`Row ${bestR + 1}`, `Column ${bestC + 1}`];
  if (puzzle.rowClues[bestR]) clueParts.push(`Row ${bestR + 1} (${puzzle.rowClues[bestR]!.label})`);
  if (puzzle.colClues[bestC]) clueParts.push(`Column ${bestC + 1} (${puzzle.colClues[bestC]!.label})`);
  if (bestR === bestC) clueParts.push('Main Diagonal distinctness');

  return {
    row: bestR,
    col: bestC,
    value: forced,
    ruleType: 'deduction-chain',
    title: `Deduction chain at R${bestR + 1}C${bestC + 1}`,
    explanation: `Chaining ${clueParts.join(', ')} with adjacent inequalities eliminates all alternatives at R${bestR + 1}C${bestC + 1}, forcing ${gName} (${forced}).`,
    relatedCells: [{ row: bestR, col: bestC }],
  };
}

export function formatElapsedTime(elapsedSec: number): string {
  const safe = Math.max(0, Math.floor(elapsedSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ShareCardInput {
  puzzle: CipherPuzzle;
  elapsedSec: number;
  hintsUsed: number;
  streak: number;
  hintedCells: Set<string> | string[];
  shareUrl?: string;
}

export function buildSpoilerFreeShareCard(input: ShareCardInput): string {
  const { puzzle, elapsedSec, hintsUsed, streak, hintedCells, shareUrl } = input;
  const hintedSet = hintedCells instanceof Set ? hintedCells : new Set(hintedCells);

  const header =
    puzzle.mode === 'practice'
      ? `CipherGrid Practice ${puzzle.size}x${puzzle.size} #${puzzle.puzzleNumber}`
      : `CipherGrid #${puzzle.puzzleNumber} (${puzzle.dateKey})`;

  const hintLabel = hintsUsed === 1 ? '1 Hint' : `${hintsUsed} Hints`;
  const streakPart = puzzle.mode === 'practice' ? '' : ` · ${streak}d Streak`;
  const statsLine = `Solved in ${formatElapsedTime(elapsedSec)} · ${hintLabel}${streakPart}`;

  const rows: string[] = [];
  for (let r = 0; r < puzzle.size; r++) {
    const cells: string[] = [];
    for (let c = 0; c < puzzle.size; c++) {
      if (puzzle.anchors[r][c] !== 0) {
        cells.push('■');
      } else if (hintedSet.has(`${r},${c}`)) {
        cells.push('▣');
      } else {
        cells.push('□');
      }
    }
    rows.push(cells.join(' '));
  }

  const lines = [header, statsLine, '', ...rows, '', '■ Anchor · □ Deduced · ▣ Hint'];
  if (shareUrl) {
    lines.push(shareUrl);
  }
  return lines.join('\n');
}
