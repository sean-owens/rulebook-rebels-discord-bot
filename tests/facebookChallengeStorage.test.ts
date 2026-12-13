import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  createFacebookChallenge,
  getActiveFacebookChallenge,
  getRecentFacebookGameIds,
  recordFacebookGuesses,
  recordFacebookHintPosted,
  revealFacebookChallenge,
} from '../src/utils/facebookChallengeStorage';

const GUILD = 'guild-fbs';

function data(weekStart: string, bggId = '13') {
  return {
    weekStart,
    pageId: 'page-1',
    bggId,
    title: 'Catan',
    clues: ['a', 'b', 'c'] as [string, string, string],
    boxArtUrls: [],
    bggLink: 'https://boardgamegeek.com/boardgame/13',
  };
}

describe('facebookChallengeStorage', () => {
  let tmpDir: string;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-fb-challenge-storage-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  });

  afterEach(() => {
    cwdSpy.mockRestore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates a cycle with empty progress', async () => {
    const created = await createFacebookChallenge(GUILD, data('2026-08-24'));
    expect(created).toMatchObject({
      id: `${GUILD}-fb-2026-08-24`,
      hintsPostedCount: 0,
      hintPostIds: [],
      revealed: false,
      processedCommentIds: [],
      correctCommentIds: [],
    });
    expect(await getActiveFacebookChallenge(GUILD)).toMatchObject({ id: created.id });
  });

  it('refuses a second cycle for the same period', async () => {
    await createFacebookChallenge(GUILD, data('2026-08-24'));
    await expect(createFacebookChallenge(GUILD, data('2026-08-24'))).rejects.toThrow(/duplicate/);
  });

  it('records hint posts in order', async () => {
    const { id } = await createFacebookChallenge(GUILD, data('2026-08-24'));
    await recordFacebookHintPosted(GUILD, id, 1, 'p1');
    const saved = await recordFacebookHintPosted(GUILD, id, 2, 'p2');
    expect(saved).toMatchObject({ hintsPostedCount: 2, hintPostIds: ['p1', 'p2'] });
  });

  it('records guesses idempotently, so a retried batch never double-counts', async () => {
    const { id } = await createFacebookChallenge(GUILD, data('2026-08-24'));
    await recordFacebookGuesses(GUILD, id, ['c1', 'c2'], ['c1']);
    const saved = await recordFacebookGuesses(GUILD, id, ['c1', 'c3'], ['c1']);
    expect(saved?.processedCommentIds).toEqual(['c1', 'c2', 'c3']);
    expect(saved?.correctCommentIds).toEqual(['c1']);
  });

  it('a revealed cycle is no longer active', async () => {
    const { id } = await createFacebookChallenge(GUILD, data('2026-08-24'));
    await revealFacebookChallenge(GUILD, id, 'reveal-post');
    expect(await getActiveFacebookChallenge(GUILD)).toBeUndefined();
  });

  it('reports recently used games for the no-repeat rule', async () => {
    const recent = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    const old = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
    await createFacebookChallenge(GUILD, data(recent, '13'));
    await createFacebookChallenge(GUILD, data(old, '822'));
    const ids = await getRecentFacebookGameIds(GUILD);
    expect(ids.has('13')).toBe(true);
    expect(ids.has('822')).toBe(false);
  });
});
