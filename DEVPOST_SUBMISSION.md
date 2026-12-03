# CipherGrid Daily — Devpost Submission Checklist

**Hackathon:** Reddit Game of the Day Hackathon ($35,000 USD Prize Pool)  
**Deadline:** December 9, 2026 (09:00 VN)  
**Project Name:** CipherGrid Daily (`ciphergrid-devvit`)  
**GitHub Repo:** https://github.com/cocvn157/ciphergrid-devvit  
**Live Playable Demo:** https://cocvn157.github.io/ciphergrid-devvit/  
**Demo Video CDN:** https://cdn.jsdelivr.net/gh/cocvn157/ciphergrid-devvit@media/ciphergrid-demo.mp4

---

## Pre-Submission Verification Status

- **`devvit.json` (`v1` schema):** Configured for `@devvit/web@0.15.6` (`post.dir: "dist"`, `post.entrypoints.default.height: "tall"`, `server.dir: "dist-server"`, `server.entry: "index.cjs"`, `permissions: { redis: true, reddit: true }`, `triggers.onAppInstall: "/internal/on-app-install"`, `menu.items[0].endpoint: "/internal/menu/post-create"`).
- **Shared Constraint Engine (`shared/cipherEngine.ts`):** Pure TypeScript deterministic generator, MRV backtracking uniqueness solver (`countSolutions`), live rule conflict detector (`validateBoard`), rule-explaining Smart Logic Hint analyzer (`getSmartHint`), and zero-spoiler ASCII/Unicode share card formatter (`buildSpoilerFreeShareCard`).
- **Editorial Newsprint Web App (`web/`):** React 19 + Vite 6 + bundled `@fontsource/ibm-plex-sans` & `@fontsource/ibm-plex-mono` + `lucide-react` icons + pure geometric SVG glyphs (`Circle`, `Triangle`, `Diamond`, `Hexagon`, `Cross`) on a warm tactile newsprint surface (`#F6F3EC`, `#FFFDF9`, `#EAE4D7`, `#1C1917`, `#C2410C`, `#15803D`).
- **Verification:** `npx.cmd tsc --noEmit` (0 errors), `npx.cmd vitest run` (48/48 tests passing), `npm.cmd run build` (clean `dist/` and `dist-server/index.cjs`), and headless Chrome QA (`CONSOLE_ERR=0`, `PAGE_ERR=0`, `BROKEN_IMG=0`, `MOBILE_OVERFLOW=False`).

---

## Remaining Manual Steps (PowerShell)

Run inside `C:\Users\NITRO\.gemini\antigravity\scratch\reddit-ciphergrid-devvit`:

### 1. Authenticate with Reddit Devvit CLI
```powershell
npx.cmd devvit login
```

### 2. Build & Upload App to Devvit
```powershell
npm.cmd run build
npx.cmd devvit upload
```

### 3. Playtest in Your Test Subreddit (<200 subscribers)
```powershell
npx.cmd devvit playtest <your-test-subreddit>
```
1. Wait for Devvit to install `ciphergrid-daily` on `r/<your-test-subreddit>`.
2. Open `https://www.reddit.com/r/<your-test-subreddit>/` — `onAppInstall` creates today's interactive post, or trigger **"Create CipherGrid Daily Post"** from the subreddit moderator menu.
3. Solve a puzzle inside Reddit, verify **"Post to comments"**, and copy the Reddit Interactive Post URL for Devpost.

### 4. Submit on Devpost (Before December 9, 2026 09:00 VN)
- Attach the demo video (`https://cdn.jsdelivr.net/gh/cocvn157/ciphergrid-devvit@media/ciphergrid-demo.mp4` or upload to YouTube) and screenshot.
- Link the GitHub repo (`https://github.com/cocvn157/ciphergrid-devvit`), live playable demo (`https://cocvn157.github.io/ciphergrid-devvit/`), and Reddit Interactive Post URL.
