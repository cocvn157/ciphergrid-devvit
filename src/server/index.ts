import express from 'express';
import { createServer, getServerPort, redis, reddit, context } from '@devvit/web/server';
import {
  buildSpoilerFreeShareCard,
  generateDailyPuzzle,
  getPrevUtcDateKey,
  getUtcDateKey,
  validateBoard,
} from '../../shared/cipherEngine.js';

const app = express();
app.use(express.json());

export interface LeaderboardEntry {
  username: string;
  elapsedSec: number;
  hintsUsed: number;
  streak: number;
}

app.get('/api/state', async (_req, res) => {
  try {
    const dateKey = getUtcDateKey();
    const puzzle = generateDailyPuzzle(dateKey);
    const user = await reddit.getCurrentUser().catch(() => null);
    const username = user?.username || 'redditor';

    const streakKey = `ciphergrid:streak:${username}`;
    const lastSolvedKey = `ciphergrid:last_solved:${username}`;
    const solvedKey = `ciphergrid:solved:${dateKey}:${username}`;
    const lbKey = `ciphergrid:leaderboard:${dateKey}`;

    const [streakRaw, lastSolved, solvedRaw, lbRaw] = await Promise.all([
      redis.get(streakKey),
      redis.get(lastSolvedKey),
      redis.get(solvedKey),
      redis.get(lbKey),
    ]);

    const prevDay = getPrevUtcDateKey(dateKey);
    let streak = parseInt(streakRaw || '0', 10);
    if (lastSolved && lastSolved !== dateKey && lastSolved !== prevDay) {
      streak = 0;
    }

    const leaderboard: LeaderboardEntry[] = lbRaw ? JSON.parse(lbRaw) : [];

    res.json({
      mode: 'devvit',
      username,
      dateKey,
      puzzle,
      streak,
      todayResult: solvedRaw ? JSON.parse(solvedRaw) : null,
      leaderboard: leaderboard.slice(0, 10),
    });
  } catch (err) {
    console.error('GET /api/state error:', err);
    res.status(500).json({ error: 'Failed to load daily CipherGrid state' });
  }
});

app.post('/api/submit', async (req, res) => {
  try {
    const {
      board,
      elapsedSec,
      hintsUsed,
      hintedCells,
    } = req.body as {
      board: number[][];
      elapsedSec: number;
      hintsUsed?: number;
      hintedCells?: string[];
    };

    const dateKey = getUtcDateKey();
    const puzzle = generateDailyPuzzle(dateKey);
    const validation = validateBoard(puzzle, board);

    if (!validation.isSolved) {
      res.status(400).json({
        error: 'Submitted grid does not satisfy all CipherGrid constraints',
        conflicts: validation.conflicts,
      });
      return;
    }

    const user = await reddit.getCurrentUser().catch(() => null);
    const username = user?.username || 'redditor';
    const streakKey = `ciphergrid:streak:${username}`;
    const lastSolvedKey = `ciphergrid:last_solved:${username}`;
    const solvedKey = `ciphergrid:solved:${dateKey}:${username}`;
    const lbKey = `ciphergrid:leaderboard:${dateKey}`;

    const [alreadySolved, lastSolved, streakRaw, lbRaw] = await Promise.all([
      redis.get(solvedKey),
      redis.get(lastSolvedKey),
      redis.get(streakKey),
      redis.get(lbKey),
    ]);

    let streak = parseInt(streakRaw || '0', 10);
    if (!alreadySolved) {
      const prevDay = getPrevUtcDateKey(dateKey);
      streak = lastSolved === prevDay ? streak + 1 : 1;
      await Promise.all([
        redis.set(streakKey, String(streak)),
        redis.set(lastSolvedKey, dateKey),
      ]);
    }

    const safeElapsed = Math.max(1, Math.floor(Number(elapsedSec) || 1));
    const safeHints = Math.max(0, Math.floor(Number(hintsUsed) || 0));
    const resultRecord = {
      elapsedSec: safeElapsed,
      hintsUsed: safeHints,
      streak,
      solvedAt: new Date().toISOString(),
    };

    if (!alreadySolved) {
      await redis.set(solvedKey, JSON.stringify(resultRecord));
    }

    const leaderboard: LeaderboardEntry[] = lbRaw ? JSON.parse(lbRaw) : [];
    const existingIdx = leaderboard.findIndex((e) => e.username === username);
    const entry: LeaderboardEntry = {
      username,
      elapsedSec: safeElapsed,
      hintsUsed: safeHints,
      streak,
    };
    if (existingIdx >= 0) {
      if (
        entry.hintsUsed < leaderboard[existingIdx].hintsUsed ||
        (entry.hintsUsed === leaderboard[existingIdx].hintsUsed &&
          entry.elapsedSec < leaderboard[existingIdx].elapsedSec)
      ) {
        leaderboard[existingIdx] = entry;
      }
    } else {
      leaderboard.push(entry);
    }
    leaderboard.sort((a, b) => a.hintsUsed - b.hintsUsed || a.elapsedSec - b.elapsedSec);
    await redis.set(lbKey, JSON.stringify(leaderboard.slice(0, 50)));

    if (context.subredditName && username !== 'redditor') {
      await reddit
        .setUserFlair({
          subredditName: context.subredditName,
          username,
          text: `${streak}d CipherGrid Streak`,
        })
        .catch(() => {});
    }

    const shareCard = buildSpoilerFreeShareCard({
      puzzle,
      elapsedSec: safeElapsed,
      hintsUsed: safeHints,
      streak,
      hintedCells: hintedCells ?? [],
    });

    res.json({
      ok: true,
      streak,
      shareCard,
      leaderboard: leaderboard.slice(0, 10),
    });
  } catch (err) {
    console.error('POST /api/submit error:', err);
    res.status(500).json({ error: 'Failed to submit CipherGrid solution' });
  }
});

app.post('/api/share-comment', async (req, res) => {
  try {
    const { shareCard } = req.body as { shareCard?: string };
    if (!shareCard || !context.postId) {
      res.status(400).json({ error: 'Missing shareCard or postId' });
      return;
    }
    await reddit.submitComment({
      id: context.postId,
      text: shareCard,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/share-comment error:', err);
    res.status(500).json({ error: 'Failed to post Reddit comment' });
  }
});

async function createCipherGridPost() {
  const dateKey = getUtcDateKey();
  const daily = generateDailyPuzzle(dateKey);
  return reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `CipherGrid #${daily.puzzleNumber} — Daily 5x5 Logic Puzzle (${dateKey})`,
    entry: 'default',
  });
}

app.post('/internal/on-app-install', async (_req, res) => {
  try {
    const post = await createCipherGridPost();
    res.json({ status: 'ok', postId: post.id, url: post.url });
  } catch (err) {
    console.error('POST /internal/on-app-install error:', err);
    res.status(500).json({ error: 'Failed to create CipherGrid post on install' });
  }
});

app.post('/internal/menu/post-create', async (_req, res) => {
  try {
    const post = await createCipherGridPost();
    const shortId = post.id.replace(/^t3_/, '');
    res.json({
      navigateTo: post.url || `https://reddit.com/r/${context.subredditName}/comments/${shortId}`,
    });
  } catch (err) {
    console.error('POST /internal/menu/post-create error:', err);
    res.status(400).json({ status: 'error', message: 'Failed to create post' });
  }
});

const server = createServer(app);
server.on('error', (err) => console.error(`Server error: ${err.stack}`));
server.listen(getServerPort());
