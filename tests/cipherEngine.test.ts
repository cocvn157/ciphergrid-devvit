import { describe, expect, it } from 'vitest';
import {
  buildSpoilerFreeShareCard,
  cloneGrid,
  countSolutions,
  createEmptyGrid,
  formatElapsedTime,
  generateDailyPuzzle,
  generatePracticePuzzle,
  getCandidatesForCell,
  getPrevUtcDateKey,
  getPuzzleNumberForDate,
  getRecentUtcDateKeys,
  getSmartHint,
  solvePuzzle,
  validateBoard,
  type CipherPuzzle,
} from '../shared/cipherEngine';

function assertValidSolvedGrid(puzzle: CipherPuzzle) {
  const { size, solution, anchors } = puzzle;
  expect(solution.length).toBe(size);
  for (let r = 0; r < size; r++) {
    expect(solution[r].length).toBe(size);
    expect(new Set(solution[r]).size).toBe(size);
    for (let c = 0; c < size; c++) {
      expect(solution[r][c]).toBeGreaterThanOrEqual(1);
      expect(solution[r][c]).toBeLessThanOrEqual(size);
      if (anchors[r][c] !== 0) {
        expect(anchors[r][c]).toBe(solution[r][c]);
      }
    }
  }
  for (let c = 0; c < size; c++) {
    const col = Array.from({ length: size }, (_, r) => solution[r][c]);
    expect(new Set(col).size).toBe(size);
  }
  const diag = Array.from({ length: size }, (_, i) => solution[i][i]);
  expect(new Set(diag).size).toBe(size);

  const solvedCheck = validateBoard(puzzle, solution);
  expect(solvedCheck.isComplete).toBe(true);
  expect(solvedCheck.isSolved).toBe(true);
  expect(solvedCheck.conflicts).toHaveLength(0);
}

describe('Daily 5x5 Deterministic Uniqueness (15 consecutive UTC days)', () => {
  const dates = Array.from({ length: 15 }, (_, i) => getPrevUtcDateKey('2026-12-04', i));

  it.each(dates)('generates a uniquely solvable 5x5 puzzle for %s', (dateKey) => {
    const p1 = generateDailyPuzzle(dateKey);
    const p2 = generateDailyPuzzle(dateKey);

    expect(p1).toEqual(p2);
    expect(p1.size).toBe(5);
    assertValidSolvedGrid(p1);

    const openCells = p1.anchors.flat().filter((v) => v === 0).length;
    expect(openCells).toBeGreaterThanOrEqual(17);

    expect(countSolutions(p1, 2)).toBe(1);
    expect(solvePuzzle(p1)).toEqual(p1.solution);
  });
});

describe('Practice 4x4 Generator Invariants (8 seeds)', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];

  it.each(seeds)('generates a uniquely solvable 4x4 puzzle for seed #%i', (seed) => {
    const p = generatePracticePuzzle(4, seed);
    expect(p.size).toBe(4);
    assertValidSolvedGrid(p);
    expect(countSolutions(p, 2)).toBe(1);
    expect(solvePuzzle(p)).toEqual(p.solution);
  });
});

describe('Practice 5x5 Generator Invariants (8 seeds)', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];

  it.each(seeds)('generates a uniquely solvable 5x5 puzzle for seed #%i', (seed) => {
    const p = generatePracticePuzzle(5, seed);
    expect(p.size).toBe(5);
    assertValidSolvedGrid(p);
    const openCells = p.anchors.flat().filter((v) => v === 0).length;
    expect(openCells).toBeGreaterThanOrEqual(17);
    expect(countSolutions(p, 2)).toBe(1);
  });
});

describe('Board Validation & Constraint Conflict Detection', () => {
  const basePuzzle = generateDailyPuzzle('2026-12-03');

  it('detects row duplicate conflicts', () => {
    const board = createEmptyGrid(5);
    board[0][0] = 2;
    board[0][3] = 2;
    const res = validateBoard(basePuzzle, board);
    expect(res.isSolved).toBe(false);
    expect(res.conflictKeys).toContain('0,0');
    expect(res.conflictKeys).toContain('0,3');
  });

  it('detects column duplicate conflicts', () => {
    const board = createEmptyGrid(5);
    board[1][2] = 4;
    board[4][2] = 4;
    const res = validateBoard(basePuzzle, board);
    expect(res.conflictKeys).toContain('1,2');
    expect(res.conflictKeys).toContain('4,2');
  });

  it('detects main diagonal duplicate conflicts', () => {
    const board = createEmptyGrid(5);
    board[0][0] = 3;
    board[4][4] = 3;
    const res = validateBoard(basePuzzle, board);
    expect(res.conflicts.some((c) => c.rule.includes('Main diagonal'))).toBe(true);
  });

  it('detects horizontal and vertical inequality violations', () => {
    const board = createEmptyGrid(5);
    const edge = basePuzzle.hEdges[0];
    board[edge.row][edge.col] = edge.op === '<' ? 5 : 1;
    board[edge.row][edge.col + 1] = edge.op === '<' ? 1 : 5;
    const res = validateBoard(basePuzzle, board);
    expect(res.conflicts.some((c) => c.rule.includes('inequality'))).toBe(true);
  });

  it('detects algebraic line clue violations', () => {
    const rowIdx = basePuzzle.rowClues.findIndex((c) => c?.kind === 'prefixSum');
    expect(rowIdx).toBeGreaterThanOrEqual(0);
    const clue = basePuzzle.rowClues[rowIdx]!;
    if (clue.kind === 'prefixSum') {
      const board = createEmptyGrid(5);
      // Force impossible sum mismatch
      board[rowIdx][0] = 1;
      board[rowIdx][1] = clue.sum === 3 ? 4 : 2;
      if (board[rowIdx][0] + board[rowIdx][1] !== clue.sum) {
        const res = validateBoard(basePuzzle, board);
        expect(res.conflicts.some((c) => c.rule.includes(clue.label))).toBe(true);
      }
    }
  });

  it('rejects incomplete boards even with zero conflicts', () => {
    const board = cloneGrid(basePuzzle.anchors);
    const res = validateBoard(basePuzzle, board);
    expect(res.isComplete).toBe(false);
    expect(res.isSolved).toBe(false);
  });
});

describe('Smart Logic Hint Engine', () => {
  it('can deduce an entire 5x5 daily puzzle step by step with rule explanations', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const board = cloneGrid(puzzle.anchors);
    let steps = 0;

    while (steps < 25) {
      const hint = getSmartHint(puzzle, board);
      if (!hint) break;
      expect(hint.value).toBe(puzzle.solution[hint.row][hint.col]);
      expect(hint.explanation.length).toBeGreaterThan(20);
      expect(hint.explanation).toMatch(/Row|Column|Diagonal|Edge|Sum|Parity|constraints/i);
      board[hint.row][hint.col] = hint.value;
      steps++;
    }

    expect(steps).toBeGreaterThan(10);
    expect(validateBoard(puzzle, board).isSolved).toBe(true);
  });

  it('detects and explains wrong user placement as a conflict hint', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const board = cloneGrid(puzzle.anchors);
    let targetR = -1;
    let targetC = -1;
    for (let r = 0; r < 5 && targetR === -1; r++) {
      for (let c = 0; c < 5; c++) {
        if (puzzle.anchors[r][c] === 0) {
          targetR = r;
          targetC = c;
          break;
        }
      }
    }
    const wrongVal = puzzle.solution[targetR][targetC] === 1 ? 2 : 1;
    board[targetR][targetC] = wrongVal;

    const hint = getSmartHint(puzzle, board);
    expect(hint).not.toBeNull();
    expect(hint!.ruleType).toBe('conflict');
    expect(hint!.row).toBe(targetR);
    expect(hint!.col).toBe(targetC);
    expect(hint!.value).toBe(puzzle.solution[targetR][targetC]);
  });

  it('identifies a naked single when 4 glyphs are present in row/col', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const board = cloneGrid(puzzle.solution);
    board[0][4] = 0;
    const hint = getSmartHint(puzzle, board);
    expect(hint).not.toBeNull();
    expect(hint!.row).toBe(0);
    expect(hint!.col).toBe(4);
    expect(hint!.value).toBe(puzzle.solution[0][4]);
    expect(hint!.ruleType).toBe('naked-single');
  });

  it('identifies main diagonal rule when single open cell sits on diagonal', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const board = cloneGrid(puzzle.solution);
    board[2][2] = 0;
    const hint = getSmartHint(puzzle, board);
    expect(hint).not.toBeNull();
    expect(hint!.row).toBe(2);
    expect(hint!.col).toBe(2);
    expect(hint!.ruleType).toBe('diagonal-rule');
  });

  it('returns null when board is already completely solved', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    expect(getSmartHint(puzzle, puzzle.solution)).toBeNull();
  });

  it('returns exact singleton candidate for anchor cells', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (puzzle.anchors[r][c] !== 0) {
          expect(getCandidatesForCell(puzzle, puzzle.anchors, r, c)).toEqual([
            puzzle.anchors[r][c],
          ]);
        }
      }
    }
  });
});

describe('UTC Archive, Time Formatting & Spoiler-Free Share Card', () => {
  it('computes monotonic puzzle numbers starting at #1 on 2026-11-01', () => {
    expect(getPuzzleNumberForDate('2026-11-01')).toBe(1);
    expect(getPuzzleNumberForDate('2026-12-03')).toBe(33);
  });

  it('returns 7 descending recent UTC date keys', () => {
    const keys = getRecentUtcDateKeys(7, '2026-12-03');
    expect(keys).toEqual([
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
      '2026-11-30',
      '2026-11-29',
      '2026-11-28',
      '2026-11-27',
    ]);
  });

  it('formats elapsed seconds as MM:SS', () => {
    expect(formatElapsedTime(0)).toBe('00:00');
    expect(formatElapsedTime(65)).toBe('01:05');
    expect(formatElapsedTime(609)).toBe('10:09');
  });

  it('builds zero-spoiler ASCII/Unicode share card for daily puzzle', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const card = buildSpoilerFreeShareCard({
      puzzle,
      elapsedSec: 84,
      hintsUsed: 1,
      streak: 4,
      hintedCells: new Set(['0,1']),
      shareUrl: 'https://cocvn157.github.io/ciphergrid-devvit/',
    });

    expect(card).toContain('CipherGrid #33 (2026-12-03)');
    expect(card).toContain('Solved in 01:24 · 1 Hint · 4d Streak');
    expect(card).toContain('■');
    expect(card).toContain('□');
    expect(card).toContain('▣');
    expect(card).not.toMatch(/Circle|Triangle|Diamond|Hexagon|Cross/);
  });

  it('builds spoiler-free share card for practice 4x4 mode', () => {
    const puzzle = generatePracticePuzzle(4, 3);
    const card = buildSpoilerFreeShareCard({
      puzzle,
      elapsedSec: 42,
      hintsUsed: 0,
      streak: 0,
      hintedCells: [],
    });
    expect(card).toContain('CipherGrid Practice 4x4 #3');
    expect(card).toContain('Solved in 00:42 · 0 Hints');
  });
});
