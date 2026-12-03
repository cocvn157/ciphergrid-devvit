import { Check } from 'lucide-react';
import {
  GLYPHS,
  type CipherPuzzle,
  type GlyphId,
  type SmartHint,
  type ValidationResult,
} from '../../shared/cipherEngine';
import { GlyphIcon } from './GlyphIcon';

interface CipherBoardProps {
  puzzle: CipherPuzzle;
  board: number[][];
  pencilMarks: number[][][];
  selectedCell: { row: number; col: number };
  validation: ValidationResult;
  activeHint: SmartHint | null;
  hintedCells: Set<string>;
  onSelectCell: (row: number, col: number) => void;
}

export function CipherBoard({
  puzzle,
  board,
  pencilMarks,
  selectedCell,
  validation,
  activeHint,
  hintedCells,
  onSelectCell,
}: CipherBoardProps) {
  const size = puzzle.size;
  const conflictSet = new Set(validation.conflictKeys);
  const relatedSet = new Set(
    (activeHint?.relatedCells ?? []).map((cell) => `${cell.row},${cell.col}`)
  );

  // Use CSS custom cell size matching responsive breakpoints via percentage positioning inside grid
  return (
    <div
      className="matrix-layout"
      style={{
        gridTemplateColumns: 'auto auto',
        gridTemplateRows: 'auto auto',
      }}
    >
      <div className="corner-spacer mono" title="Main diagonal glyphs are all distinct">
        ↘ All ≠
      </div>

      <div
        className="col-clues-row"
        style={{
          gridTemplateColumns: `repeat(${size}, 1fr)`,
        }}
      >
        {puzzle.colClues.map((clue, c) => {
          const ok = validation.colSatisfied[c];
          return (
            <div
              key={`col-clue-${c}`}
              className={`col-clue-chip mono ${ok ? 'satisfied' : ''}`}
              title={clue ? `Column ${c + 1} constraint: ${clue.label}` : `Column ${c + 1}`}
            >
              <span>{clue ? clue.label : `C${c + 1}`}</span>
              {ok && <Check size={12} strokeWidth={2} aria-hidden="true" />}
            </div>
          );
        })}
      </div>

      <div
        className="row-clues-col"
        style={{
          gridTemplateRows: `repeat(${size}, 1fr)`,
          height: '100%',
        }}
      >
        {puzzle.rowClues.map((clue, r) => {
          const ok = validation.rowSatisfied[r];
          return (
            <div
              key={`row-clue-${r}`}
              className={`row-clue-chip mono ${ok ? 'satisfied' : ''}`}
              title={clue ? `Row ${r + 1} constraint: ${clue.label}` : `Row ${r + 1}`}
            >
              <span>{clue ? clue.label : `R${r + 1}`}</span>
              {ok && <Check size={12} strokeWidth={2} aria-hidden="true" />}
            </div>
          );
        })}
      </div>

      <div className="puzzle-grid-wrap">
        <div
          className="puzzle-grid"
          role="grid"
          aria-label={`${size} by ${size} CipherGrid constraint puzzle`}
          style={{
            gridTemplateColumns: `repeat(${size}, 1fr)`,
            gridTemplateRows: `repeat(${size}, 1fr)`,
          }}
        >
          {Array.from({ length: size }, (_, r) =>
            Array.from({ length: size }, (_, c) => {
              const key = `${r},${c}`;
              const val = board[r][c];
              const isAnchor = puzzle.anchors[r][c] !== 0;
              const isSelected = selectedCell.row === r && selectedCell.col === c;
              const isConflict = conflictSet.has(key);
              const isHinted =
                hintedCells.has(key) ||
                (activeHint?.row === r && activeHint?.col === c);
              const isRelated = relatedSet.has(key) && !isSelected;
              const isDiag = r === c;
              const marks = pencilMarks[r]?.[c] ?? [];

              const glyphName = val > 0 ? GLYPHS[val as GlyphId].name : 'Empty';
              const classes = [
                'grid-cell',
                isDiag ? 'is-diagonal' : '',
                isAnchor ? 'is-anchor' : '',
                isRelated ? 'is-related' : '',
                isHinted ? 'is-hinted' : '',
                isConflict ? 'is-conflict' : '',
                isSelected ? 'is-selected' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={key}
                  type="button"
                  role="gridcell"
                  aria-label={`Row ${r + 1} Column ${c + 1}, ${isAnchor ? 'Anchor ' : ''}${glyphName}`}
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  className={classes}
                  onClick={() => onSelectCell(r, c)}
                >
                  {isAnchor && <span className="anchor-pip" aria-hidden="true" />}

                  {val > 0 ? (
                    <>
                      <GlyphIcon
                        id={val as GlyphId}
                        size={26}
                        color={
                          isConflict
                            ? 'var(--conflict)'
                            : isAnchor
                              ? 'var(--ink-primary)'
                              : 'var(--accent)'
                        }
                      />
                      <span className="cell-weight mono" aria-hidden="true">
                        {val}
                      </span>
                    </>
                  ) : marks.length > 0 ? (
                    <div className="pencil-grid" aria-label={`Candidates ${marks.join(' ')}`}>
                      {[1, 2, 3, 4, 5].slice(0, size).map((candidate) => (
                        <span key={candidate} className="pencil-mark mono">
                          {marks.includes(candidate) ? candidate : ''}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Horizontal inequality markers */}
        {puzzle.hEdges.map((edge) => {
          const leftPct = ((edge.col + 1) / size) * 100;
          const topPct = ((edge.row + 0.5) / size) * 100;
          return (
            <span
              key={`h-${edge.row}-${edge.col}`}
              className="edge-badge"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              aria-hidden="true"
            >
              {edge.op}
            </span>
          );
        })}

        {/* Vertical inequality markers */}
        {puzzle.vEdges.map((edge) => {
          const leftPct = ((edge.col + 0.5) / size) * 100;
          const topPct = ((edge.row + 1) / size) * 100;
          return (
            <span
              key={`v-${edge.row}-${edge.col}`}
              className="edge-badge"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              aria-hidden="true"
            >
              {edge.op === '<' ? '∧' : '∨'}
            </span>
          );
        })}

        {/* Diagonal corner equality / inequality markers */}
        {puzzle.diagEdges.map((edge) => {
          const leftPct = ((edge.col + 1) / size) * 100;
          const topPct = ((edge.row + 1) / size) * 100;
          return (
            <span
              key={`d-${edge.row}-${edge.col}`}
              className="edge-badge diag"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              title={
                edge.relation === '='
                  ? 'Diagonal pair must hold the same glyph'
                  : 'Diagonal pair must hold different glyphs'
              }
              aria-hidden="true"
            >
              {edge.relation}
            </span>
          );
        })}
      </div>
    </div>
  );
}
