# CipherGrid Daily — 5×5 Constraint Deduction Puzzle (Reddit Devvit Web)

Built for **Reddit's Game of the Day Hackathon** (`$35,000 USD` prize pool) using **Devvit Web** (`@devvit/web@0.15.6`).

- **Live Playable Demo:** https://cocvn157.github.io/ciphergrid-devvit/
- **Demo Walkthrough Video:** https://cdn.jsdelivr.net/gh/cocvn157/ciphergrid-devvit@media/ciphergrid-demo.mp4

## Core Mechanics & Features

- **Deterministic Daily 5×5 Grid (`shared/cipherEngine.ts`):** Each UTC day (`CipherGrid #N`, starting `#1` on `2026-11-01`) generates a deterministic `5×5` Diagonal Latin Square of five pure-SVG geometric glyphs (`Circle`, `Triangle`, `Diamond`, `Hexagon`, `Cross` — weights `1` to `5`) with locked anchors, orthogonal neighbor inequalities (`<`, `>`, `∧`, `∨`), diagonal neighbor links (`=`, `<>`), main-diagonal distinctness, and row/column algebraic clues (`C1+C2`, `C1+End`, `Odd`/`Even`).
- **Guaranteed Unique Solution:** Every generated Daily (`5×5`) and Practice (`4×4` / `5×5`) puzzle is verified at generation time by `countSolutions(puzzle, 2) === 1` using an MRV backtracking constraint solver.
- **Smart Logic Hint Engine (`H`):** Explains *which* specific row, column, diagonal, inequality edge, or algebraic clue deduces a cell — zero blind reveals.
- **Tactile Controls:** Full keyboard navigation (`Arrows` / `WASD`), glyph placement (`1`–`5`), candidate pencil marks (`P` or `Shift+1..5`), multi-step Undo (`Z`), Reset (`R`), audio toggle (`M`), and collapsible deduction guide (`?`).
- **7-Day Daily Archive & Endless Practice:** Replay the 7 most recent UTC daily boards or generate unlimited seeded `4×4` and `5×5` practice puzzles.
- **Zero-Spoiler Share Card:** Copies or posts a clean ASCII/Unicode completion grid (`■ Anchor · □ Deduced · ▣ Hint`) with solve time, hint count, and UTC streak without leaking glyph positions.
- **Reddit Devvit Server Integration (`src/server/index.ts`):** Validates submitted grids server-side via `validateBoard()`, persists UTC streaks and daily top-10 leaderboards in Devvit Redis, updates user streak flair, and supports one-click comment sharing (`POST /api/share-comment`).

## Build & Verification

```powershell
npm.cmd install
npx.cmd tsc --noEmit
npx.cmd vitest run
npm.cmd run build
```

## Deploy to Reddit (Devvit)

```powershell
npx.cmd devvit login
npm.cmd run build
npx.cmd devvit upload
npx.cmd devvit playtest <your-test-subreddit>
```

## License

MIT — 2026 Luu Quoc Trung (`@cocvn157`)
