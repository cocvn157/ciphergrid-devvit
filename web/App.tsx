import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Grid2x2,
  HelpCircle,
  Lightbulb,
  Pencil,
  RotateCcw,
  Send,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GLYPHS,
  buildSpoilerFreeShareCard,
  cloneGrid,
  formatElapsedTime,
  generateDailyPuzzle,
  generatePracticePuzzle,
  getPrevUtcDateKey,
  getRecentUtcDateKeys,
  getSmartHint,
  getUtcDateKey,
  validateBoard,
  type CipherPuzzle,
  type GlyphId,
  type SmartHint,
} from '../shared/cipherEngine';
import { CipherBoard } from './components/CipherBoard';
import { GlyphIcon } from './components/GlyphIcon';
import { playTone } from './utils/sound';

interface HistorySnapshot {
  board: number[][];
  pencilMarks: number[][][];
}

interface LeaderboardRow {
  username: string;
  elapsedSec: number;
  hintsUsed: number;
  streak: number;
}

const STORAGE_STREAK = 'ciphergrid_streak_v1';
const STORAGE_LAST_SOLVED = 'ciphergrid_last_solved_v1';
const STORAGE_SOLVED_PREFIX = 'ciphergrid_solved_v1_';

function createEmptyPencilGrid(size: number): number[][][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => []));
}

function clonePencilGrid(marks: number[][][]): number[][][] {
  return marks.map((row) => row.map((cell) => [...cell]));
}

function findFirstEditableCell(puzzle: CipherPuzzle): { row: number; col: number } {
  for (let r = 0; r < puzzle.size; r++) {
    for (let c = 0; c < puzzle.size; c++) {
      if (puzzle.anchors[r][c] === 0) return { row: r, col: c };
    }
  }
  return { row: 0, col: 0 };
}

function readLocalStreak(todayKey: string): number {
  try {
    const raw = localStorage.getItem(STORAGE_STREAK);
    const last = localStorage.getItem(STORAGE_LAST_SOLVED);
    const prev = getPrevUtcDateKey(todayKey, 1);
    let streak = parseInt(raw || '0', 10) || 0;
    if (last && last !== todayKey && last !== prev) {
      streak = 0;
    }
    return streak;
  } catch {
    return 0;
  }
}

function recordLocalSolve(dateKey: string, elapsedSec: number, hintsUsed: number): number {
  try {
    const solvedKey = `${STORAGE_SOLVED_PREFIX}${dateKey}`;
    const already = localStorage.getItem(solvedKey);
    const currentStreak = readLocalStreak(dateKey);
    const last = localStorage.getItem(STORAGE_LAST_SOLVED);
    const prev = getPrevUtcDateKey(dateKey, 1);

    let nextStreak = currentStreak;
    if (!already) {
      nextStreak = last === prev ? currentStreak + 1 : 1;
      localStorage.setItem(STORAGE_STREAK, String(nextStreak));
      localStorage.setItem(STORAGE_LAST_SOLVED, dateKey);
      localStorage.setItem(
        solvedKey,
        JSON.stringify({ elapsedSec, hintsUsed, solvedAt: new Date().toISOString() })
      );
    }
    return nextStreak;
  } catch {
    return 1;
  }
}

function isLocalDateSolved(dateKey: string): boolean {
  try {
    return Boolean(localStorage.getItem(`${STORAGE_SOLVED_PREFIX}${dateKey}`));
  } catch {
    return false;
  }
}

export function App() {
  const todayKey = useMemo(() => getUtcDateKey(), []);
  const archiveDates = useMemo(() => getRecentUtcDateKeys(7, todayKey), [todayKey]);

  const [mode, setMode] = useState<'daily' | 'archive' | 'practice'>('daily');
  const [archiveDate, setArchiveDate] = useState<string>(archiveDates[1] ?? todayKey);
  const [practiceSize, setPracticeSize] = useState<4 | 5>(5);
  const [practiceSeed, setPracticeSeed] = useState<number>(1);

  const puzzle = useMemo<CipherPuzzle>(() => {
    if (mode === 'daily') return generateDailyPuzzle(todayKey);
    if (mode === 'archive') {
      const p = generateDailyPuzzle(archiveDate);
      return { ...p, mode: 'archive' };
    }
    return generatePracticePuzzle(practiceSize, practiceSeed);
  }, [mode, todayKey, archiveDate, practiceSize, practiceSeed]);

  const [board, setBoard] = useState<number[][]>(() => cloneGrid(puzzle.anchors));
  const [pencilMarks, setPencilMarks] = useState<number[][][]>(() =>
    createEmptyPencilGrid(puzzle.size)
  );
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>(() =>
    findFirstEditableCell(puzzle)
  );
  const [pencilMode, setPencilMode] = useState<boolean>(false);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [hintedCells, setHintedCells] = useState<Set<string>>(() => new Set());
  const [activeHint, setActiveHint] = useState<SmartHint | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [streak, setStreak] = useState<number>(() => readLocalStreak(todayKey));
  const [copiedShare, setCopiedShare] = useState<boolean>(false);
  const [commentStatus, setCommentStatus] = useState<string>('');
  const [isDevvitRuntime, setIsDevvitRuntime] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [solveSubmittedForId, setSolveSubmittedForId] = useState<string | null>(null);

  // Reset board state cleanly whenever puzzle switches
  useEffect(() => {
    setBoard(cloneGrid(puzzle.anchors));
    setPencilMarks(createEmptyPencilGrid(puzzle.size));
    setUndoStack([]);
    setSelectedCell(findFirstEditableCell(puzzle));
    setHintsUsed(0);
    setHintedCells(new Set());
    setActiveHint(null);
    setElapsedSec(0);
    setCopiedShare(false);
    setCommentStatus('');
    setSolveSubmittedForId(null);
  }, [puzzle]);

  // Devvit runtime bootstrap (strictly guarded to avoid 404 console errors on static web)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname;
    const devvitHint =
      host.endsWith('devvit.net') || window.location.search.includes('devvit=1');
    if (!devvitHint) return;

    fetch('/api/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || data.mode !== 'devvit') return;
        setIsDevvitRuntime(true);
        if (typeof data.streak === 'number') setStreak(data.streak);
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
      })
      .catch(() => {});
  }, []);

  const validation = useMemo(() => validateBoard(puzzle, board), [puzzle, board]);

  // 1-second timer while puzzle is unsolved
  useEffect(() => {
    if (validation.isSolved) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [validation.isSolved]);

  // Record solve & notify Devvit backend once per puzzle solve
  useEffect(() => {
    if (!validation.isSolved || solveSubmittedForId === puzzle.id) return;
    setSolveSubmittedForId(puzzle.id);
    playTone(soundEnabled, 'solve');

    if (puzzle.mode === 'daily' && puzzle.dateKey) {
      const updatedStreak = recordLocalSolve(puzzle.dateKey, elapsedSec, hintsUsed);
      setStreak(updatedStreak);

      if (isDevvitRuntime) {
        fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            board,
            elapsedSec,
            hintsUsed,
            hintedCells: Array.from(hintedCells),
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((res) => {
            if (!res) return;
            if (typeof res.streak === 'number') setStreak(res.streak);
            if (Array.isArray(res.leaderboard)) setLeaderboard(res.leaderboard);
          })
          .catch(() => {});
      }
    }
  }, [
    validation.isSolved,
    solveSubmittedForId,
    puzzle,
    elapsedSec,
    hintsUsed,
    soundEnabled,
    isDevvitRuntime,
    board,
    hintedCells,
  ]);

  const filledCount = useMemo(() => {
    let count = 0;
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        if (board[r][c] !== 0) count++;
      }
    }
    return count;
  }, [board, puzzle.size]);

  const totalCells = puzzle.size * puzzle.size;

  const pushHistory = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-49),
      { board: cloneGrid(board), pencilMarks: clonePencilGrid(pencilMarks) },
    ]);
  }, [board, pencilMarks]);

  const applyGlyphOrPencil = useCallback(
    (glyphVal: number, forcePencil = false) => {
      if (validation.isSolved) return;
      if (glyphVal < 1 || glyphVal > puzzle.size) return;
      const { row, col } = selectedCell;
      if (puzzle.anchors[row][col] !== 0) return;

      pushHistory();
      setActiveHint(null);

      if (forcePencil || pencilMode) {
        setPencilMarks((prev) => {
          const next = clonePencilGrid(prev);
          const list = next[row][col];
          if (list.includes(glyphVal)) {
            next[row][col] = list.filter((x) => x !== glyphVal);
          } else {
            next[row][col] = [...list, glyphVal].sort((a, b) => a - b);
          }
          return next;
        });
        playTone(soundEnabled, 'pencil');
        return;
      }

      const nextBoard = cloneGrid(board);
      const nextVal = nextBoard[row][col] === glyphVal ? 0 : glyphVal;
      nextBoard[row][col] = nextVal;
      setBoard(nextBoard);

      setPencilMarks((prev) => {
        const next = clonePencilGrid(prev);
        next[row][col] = [];
        return next;
      });

      const check = validateBoard(puzzle, nextBoard);
      if (check.conflictKeys.includes(`${row},${col}`)) {
        playTone(soundEnabled, 'error');
      } else {
        playTone(soundEnabled, 'place');
      }
    },
    [validation.isSolved, puzzle, selectedCell, pushHistory, pencilMode, soundEnabled, board]
  );

  const clearSelectedCell = useCallback(() => {
    if (validation.isSolved) return;
    const { row, col } = selectedCell;
    if (puzzle.anchors[row][col] !== 0) return;
    if (board[row][col] === 0 && pencilMarks[row][col].length === 0) return;

    pushHistory();
    setActiveHint(null);
    setBoard((prev) => {
      const next = cloneGrid(prev);
      next[row][col] = 0;
      return next;
    });
    setPencilMarks((prev) => {
      const next = clonePencilGrid(prev);
      next[row][col] = [];
      return next;
    });
    playTone(soundEnabled, 'undo');
  }, [validation.isSolved, selectedCell, puzzle.anchors, board, pencilMarks, pushHistory, soundEnabled]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || validation.isSolved) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setBoard(last.board);
    setPencilMarks(last.pencilMarks);
    setActiveHint(null);
    playTone(soundEnabled, 'undo');
  }, [undoStack, validation.isSolved, soundEnabled]);

  const handleReset = useCallback(() => {
    setBoard(cloneGrid(puzzle.anchors));
    setPencilMarks(createEmptyPencilGrid(puzzle.size));
    setUndoStack([]);
    setActiveHint(null);
    setHintedCells(new Set());
    playTone(soundEnabled, 'undo');
  }, [puzzle, soundEnabled]);

  const handleSmartHint = useCallback(() => {
    if (validation.isSolved) return;
    const hint = getSmartHint(puzzle, board);
    if (!hint) return;

    pushHistory();
    const nextBoard = cloneGrid(board);
    nextBoard[hint.row][hint.col] = hint.value;
    setBoard(nextBoard);
    setPencilMarks((prev) => {
      const next = clonePencilGrid(prev);
      next[hint.row][hint.col] = [];
      return next;
    });
    setSelectedCell({ row: hint.row, col: hint.col });
    setActiveHint(hint);
    setHintsUsed((prev) => prev + 1);
    setHintedCells((prev) => {
      const next = new Set(prev);
      next.add(`${hint.row},${hint.col}`);
      return next;
    });
    playTone(soundEnabled, 'hint');
  }, [validation.isSolved, puzzle, board, pushHistory, soundEnabled]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setSelectedCell((prev) => ({
          row: (prev.row - 1 + puzzle.size) % puzzle.size,
          col: prev.col,
        }));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setSelectedCell((prev) => ({
          row: (prev.row + 1) % puzzle.size,
          col: prev.col,
        }));
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setSelectedCell((prev) => ({
          row: prev.row,
          col: (prev.col - 1 + puzzle.size) % puzzle.size,
        }));
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setSelectedCell((prev) => ({
          row: prev.row,
          col: (prev.col + 1) % puzzle.size,
        }));
      } else if (e.key >= '1' && e.key <= '5') {
        const digit = Number(e.key);
        if (digit <= puzzle.size) {
          e.preventDefault();
          applyGlyphOrPencil(digit, e.shiftKey);
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        clearSelectedCell();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setPencilMode((prev) => !prev);
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleSmartHint();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setSoundEnabled((prev) => !prev);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowGuide((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [puzzle.size, applyGlyphOrPencil, clearSelectedCell, handleUndo, handleSmartHint, handleReset]);

  const shareCardText = useMemo(() => {
    if (!validation.isSolved) return '';
    return buildSpoilerFreeShareCard({
      puzzle,
      elapsedSec,
      hintsUsed,
      streak,
      hintedCells,
      shareUrl: 'https://cocvn157.github.io/ciphergrid-devvit/',
    });
  }, [validation.isSolved, puzzle, elapsedSec, hintsUsed, streak, hintedCells]);

  const handleCopyShare = async () => {
    if (!shareCardText) return;
    try {
      await navigator.clipboard.writeText(shareCardText);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareCardText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const handlePostRedditComment = async () => {
    if (!shareCardText || !isDevvitRuntime) return;
    try {
      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareCard: shareCardText }),
      });
      setCommentStatus(res.ok ? 'Posted to thread comments' : 'Unable to post comment');
    } catch {
      setCommentStatus('Unable to post comment');
    }
  };

  const selectedVal = board[selectedCell.row]?.[selectedCell.col] ?? 0;
  const archiveIdx = archiveDates.indexOf(archiveDate);

  const headerContext =
    mode === 'practice'
      ? `Practice ${practiceSize}×${practiceSize} · Seed #${practiceSeed}`
      : `CipherGrid #${puzzle.puzzleNumber} · ${puzzle.dateKey} UTC`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <GlyphIcon id={4} size={20} color="#C2410C" />
          </div>
          <div>
            <h1 className="brand-title">CipherGrid Daily</h1>
            <div className="brand-meta mono">{headerContext}</div>
          </div>
        </div>

        <div className="stat-strip" aria-label="Session statistics">
          <div className="stat-item">
            <span className="stat-label">Time</span>
            <span className="stat-value mono">{formatElapsedTime(elapsedSec)}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Hints</span>
            <span className="stat-value mono">{hintsUsed}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Cells</span>
            <span className={`stat-value mono ${validation.isSolved ? 'solved' : ''}`}>
              {filledCount}/{totalCells}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Streak</span>
            <span className="stat-value mono accent">{streak}d</span>
          </div>
        </div>
      </header>

      <div className="toolbar">
        <div className="toolbar-left">
          <div className="segmented" role="tablist" aria-label="Puzzle mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'daily'}
              className={`seg-btn ${mode === 'daily' ? 'active' : ''}`}
              onClick={() => setMode('daily')}
            >
              <Calendar size={16} strokeWidth={1.5} />
              Daily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'archive'}
              className={`seg-btn ${mode === 'archive' ? 'active' : ''}`}
              onClick={() => setMode('archive')}
            >
              <Award size={16} strokeWidth={1.5} />
              Archive
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'practice'}
              className={`seg-btn ${mode === 'practice' ? 'active' : ''}`}
              onClick={() => setMode('practice')}
            >
              <Grid2x2 size={16} strokeWidth={1.5} />
              Practice
            </button>
          </div>

          {mode === 'archive' && (
            <div className="sub-bar" aria-label="Daily archive selector">
              <button
                type="button"
                className="mini-btn"
                aria-label="Older archived day"
                disabled={archiveIdx >= archiveDates.length - 1}
                onClick={() => setArchiveDate(archiveDates[archiveIdx + 1])}
              >
                <ChevronLeft size={16} strokeWidth={1.5} />
              </button>
              <select
                className="archive-select mono"
                aria-label="Select archived date"
                value={archiveDate}
                onChange={(e) => setArchiveDate(e.target.value)}
              >
                {archiveDates.map((d) => (
                  <option key={d} value={d}>
                    {d} {isLocalDateSolved(d) ? '(Solved)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="mini-btn"
                aria-label="Newer archived day"
                disabled={archiveIdx <= 0}
                onClick={() => setArchiveDate(archiveDates[archiveIdx - 1])}
              >
                <ChevronRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          )}

          {mode === 'practice' && (
            <div className="sub-bar" aria-label="Practice configuration">
              <button
                type="button"
                className={`mini-btn ${practiceSize === 4 ? 'active' : ''}`}
                onClick={() => setPracticeSize(4)}
              >
                4×4
              </button>
              <button
                type="button"
                className={`mini-btn ${practiceSize === 5 ? 'active' : ''}`}
                onClick={() => setPracticeSize(5)}
              >
                5×5
              </button>
              <button
                type="button"
                className="mini-btn"
                aria-label="Previous practice seed"
                disabled={practiceSeed <= 1}
                onClick={() => setPracticeSeed((s) => Math.max(1, s - 1))}
              >
                <ChevronLeft size={16} strokeWidth={1.5} />
              </button>
              <span className="seed-label mono">#{practiceSeed}</span>
              <button
                type="button"
                className="mini-btn"
                aria-label="Next practice seed"
                onClick={() => setPracticeSeed((s) => s + 1)}
              >
                <ChevronRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className={`tool-btn ${pencilMode ? 'is-on' : ''}`}
            aria-pressed={pencilMode}
            onClick={() => setPencilMode((p) => !p)}
            title="Toggle candidate pencil marks (P or Shift+1..5)"
          >
            <Pencil size={16} strokeWidth={1.5} />
            Pencil
            <span className="keycap">P</span>
          </button>

          <button
            type="button"
            className="tool-btn"
            disabled={undoStack.length === 0 || validation.isSolved}
            onClick={handleUndo}
            title="Undo last step (Z)"
          >
            <Undo2 size={16} strokeWidth={1.5} />
            Undo
            <span className="keycap">Z</span>
          </button>

          <button
            type="button"
            className="tool-btn primary-hint"
            disabled={validation.isSolved}
            onClick={handleSmartHint}
            title="Deduce one cell with rule explanation (H)"
          >
            <Lightbulb size={16} strokeWidth={1.5} />
            Hint
            <span className="keycap">H</span>
          </button>

          <button
            type="button"
            className="tool-btn"
            onClick={handleReset}
            title="Reset board to anchors (R)"
          >
            <RotateCcw size={16} strokeWidth={1.5} />
            Reset
          </button>

          <button
            type="button"
            className="tool-btn"
            aria-pressed={soundEnabled}
            onClick={() => setSoundEnabled((s) => !s)}
            title="Toggle sound effects (M)"
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {soundEnabled ? (
              <Volume2 size={16} strokeWidth={1.5} />
            ) : (
              <VolumeX size={16} strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            className={`tool-btn ${showGuide ? 'is-on' : ''}`}
            aria-expanded={showGuide}
            onClick={() => setShowGuide((g) => !g)}
            title="Toggle deduction rules (?)"
            aria-label="Toggle deduction rules"
          >
            <HelpCircle size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {showGuide && (
        <section className="guide-card" aria-label="CipherGrid deduction rules">
          <div>
            <div className="guide-item-title">Latin grid and diagonal</div>
            <p className="guide-item-text">
              Place each glyph once per row, once per column, and once along the main top-left to bottom-right diagonal.
            </p>
          </div>
          <div>
            <div className="guide-item-title">Inequality and diagonal edges</div>
            <p className="guide-item-text">
              Edge arrows compare glyph weights (1 Circle &lt; 2 Triangle &lt; 3 Diamond &lt; 4 Hexagon &lt; 5 Cross). Corner marks (= or &lt;&gt;) link diagonal neighbors.
            </p>
          </div>
          <div>
            <div className="guide-item-title">Algebraic line headers</div>
            <p className="guide-item-text">
              C1+C2 shows the sum of the first two cells, C1+End adds the first and last cell, and Odd/Even constrains the center cell.
            </p>
          </div>
          <div>
            <div className="guide-item-title">Keyboard shortcuts</div>
            <p className="guide-item-text">
              Move with Arrows or WASD, stamp with 1–5, hold Shift for pencil candidates, Z to undo, and H for a rule-based hint.
            </p>
          </div>
        </section>
      )}

      <main className="stage">
        <section className="board-card" aria-label="Puzzle board">
          <div className="board-header-strip">
            <div className="diag-rule-pill">
              <span
                className={`diag-status-dot ${validation.diagSatisfied ? 'satisfied' : ''}`}
                aria-hidden="true"
              />
              <span>Main diagonal: all glyphs distinct</span>
            </div>
            <span className="board-progress-label mono">
              {puzzle.difficultyLabel}
            </span>
          </div>

          <CipherBoard
            puzzle={puzzle}
            board={board}
            pencilMarks={pencilMarks}
            selectedCell={selectedCell}
            validation={validation}
            activeHint={activeHint}
            hintedCells={hintedCells}
            onSelectCell={(row, col) => setSelectedCell({ row, col })}
          />

          <div className="glyph-dock" aria-label="Glyph stamp palette">
            {([1, 2, 3, 4, 5] as GlyphId[]).slice(0, puzzle.size).map((id) => {
              const g = GLYPHS[id];
              return (
                <button
                  key={id}
                  type="button"
                  className={`glyph-btn ${selectedVal === id ? 'is-active-value' : ''}`}
                  disabled={validation.isSolved}
                  onClick={() => applyGlyphOrPencil(id, false)}
                >
                  <GlyphIcon id={id} size={20} color="var(--ink-primary)" />
                  <span className="glyph-btn-meta">
                    <span className="glyph-btn-name">{g.name}</span>
                    <span className="glyph-btn-key mono">Key {g.key}</span>
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              className="clear-btn"
              disabled={validation.isSolved}
              onClick={clearSelectedCell}
            >
              Clear
            </button>
          </div>
        </section>

        <aside className="side-column">
          {validation.isSolved && (
            <section className="victory-card" aria-live="polite">
              <h2 className="victory-title">
                <Check size={18} strokeWidth={2} />
                Grid verified
              </h2>
              <p className="panel-copy">
                Solved in <span className="mono">{formatElapsedTime(elapsedSec)}</span> with{' '}
                <span className="mono">{hintsUsed}</span>{' '}
                {hintsUsed === 1 ? 'hint' : 'hints'}.
              </p>
              <pre className="share-preview">{shareCardText}</pre>
              <div className="victory-actions">
                <button type="button" className="btn-primary" onClick={handleCopyShare}>
                  {copiedShare ? (
                    <>
                      <Check size={16} strokeWidth={1.5} />
                      Copied card
                    </>
                  ) : (
                    <>
                      <Copy size={16} strokeWidth={1.5} />
                      Copy result card
                    </>
                  )}
                </button>
                {isDevvitRuntime && mode === 'daily' && (
                  <button type="button" className="btn-secondary" onClick={handlePostRedditComment}>
                    <Send size={16} strokeWidth={1.5} />
                    Post to comments
                  </button>
                )}
                {mode === 'practice' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setPracticeSeed((s) => s + 1)}
                  >
                    Next seed
                  </button>
                )}
              </div>
              {commentStatus && <div className="brand-meta">{commentStatus}</div>}
            </section>
          )}

          <section className="panel-card" aria-label="Deduction assistant">
            <h2 className="panel-heading">
              <Lightbulb size={16} strokeWidth={1.5} />
              Deduction log
            </h2>

            {validation.conflicts.length > 0 && (
              <div className="conflict-callout" role="alert">
                {validation.conflicts[0].rule}
              </div>
            )}

            {activeHint ? (
              <div className="hint-callout" aria-live="polite">
                <div className="hint-callout-title">{activeHint.title}</div>
                <p className="hint-callout-body">{activeHint.explanation}</p>
              </div>
            ) : (
              <p className="panel-copy">
                Select any open cell and stamp a glyph from 1 to {puzzle.size}. Press{' '}
                <span className="keycap">H</span> for a rule-backed deduction step.
              </p>
            )}

            <ul className="rule-list">
              <li>
                <span className="rule-code mono">C1+C2 / R1+R2</span>
                <span>Sum of first two cells in line</span>
              </li>
              <li>
                <span className="rule-code mono">C1+End / R1+End</span>
                <span>Sum of outer endpoint cells</span>
              </li>
              <li>
                <span className="rule-code mono">C3:Odd / Even</span>
                <span>Center glyph parity weight</span>
              </li>
              <li>
                <span className="rule-code mono">&lt; &gt; ∧ ∨</span>
                <span>Adjacent weight comparison</span>
              </li>
              <li>
                <span className="rule-code mono">= / &lt;&gt;</span>
                <span>Diagonal neighbor match or differ</span>
              </li>
            </ul>
          </section>

          <section className="panel-card" aria-label="Daily standings">
            <h2 className="panel-heading">
              <Award size={16} strokeWidth={1.5} />
              Daily standings
            </h2>
            {leaderboard.length > 0 ? (
              <ol className="lb-list">
                {leaderboard.map((row, idx) => (
                  <li key={row.username} className="lb-row">
                    <span className="lb-user">
                      <span className="mono">#{idx + 1}</span>
                      <span>u/{row.username}</span>
                    </span>
                    <span className="lb-meta mono">
                      {formatElapsedTime(row.elapsedSec)} · {row.hintsUsed}h
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="panel-copy">
                {isDevvitRuntime
                  ? 'Solve today’s daily grid to record your time on the subreddit board.'
                  : 'Standalone preview mode tracks your daily UTC streak and archive completions locally in your browser.'}
              </p>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}
