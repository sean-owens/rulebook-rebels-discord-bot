import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

// Every Graph API call is mocked — these tests cover what the bot decides to
// do with guesses and schedule steps, not Facebook itself.
vi.mock('../src/social/facebookClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/social/facebookClient')>()),
  createPagePhotoPost: vi.fn(async () => ({ postId: 'page_post-1', photoId: 'photo-1' })),
  getPostComments: vi.fn(async () => []),
  hideComment: vi.fn(async () => {}),
  replyToComment: vi.fn(async () => 'reply-1'),
  deletePagePost: vi.fn(async () => {}),
}));

// Rendering is covered in challengeCard.test.ts; a stub keeps these fast.
vi.mock('../src/flyer/challengeCard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/flyer/challengeCard')>()),
  renderHintCard: vi.fn(async () => Buffer.from('hint-png')),
  renderRevealCard: vi.fn(async () => Buffer.from('reveal-png')),
}));

// The pick itself (BGG lookups) is covered by the Discord challenge's tests.
vi.mock('../src/utils/boardGameChallenge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/boardGameChallenge')>()),
  selectChallengeGame: vi.fn(async () => ({
    id: '13',
    name: 'Catan',
    bggLink: 'https://boardgamegeek.com/boardgame/13',
    minPlayers: 3,
    maxPlayers: 4,
    suggestedPlayers: 4,
    minPlaytime: 60,
    maxPlaytime: 120,
    weight: 2.3,
    thumbnail: 'https://img.example/thumb.jpg',
    image: 'https://img.example/full.jpg',
    expansions: [],
    tags: [],
    categories: ['Economic'],
    mechanics: ['Dice Rolling'],
    howToPlayUrl: null,
    yearPublished: 1995,
    designers: ['Klaus Teuber'],
    publishers: ['KOSMOS'],
  })),
}));

import * as client from '../src/social/facebookClient';
import { renderHintCard, renderRevealCard } from '../src/flyer/challengeCard';
import { selectChallengeGame } from '../src/utils/boardGameChallenge';
import {
  REPLY_AMBIGUOUS,
  REPLY_CLOSE,
  REPLY_CORRECT,
  REPLY_WRONG,
  buildHintCaption,
  buildRevealCaption,
  checkAndAdvanceFacebookChallenges,
  facebookChallengeBlocker,
  fetchBoxArt,
  formatDateLabel,
  formatScheduleLabel,
  judgeGuess,
  pollFacebookChallengeComments,
  postFacebookReveal,
  processChallengeComments,
} from '../src/social/facebookChallenge';
import {
  FacebookChallenge,
  createFacebookChallenge,
  getActiveFacebookChallenge,
  getFacebookChallengesForGuild,
  recordFacebookHintPosted,
  revealFacebookChallenge,
} from '../src/utils/facebookChallengeStorage';
import { createWeeklyChallenge } from '../src/utils/boardGameChallengeStorage';
import { getGuildConfig, updateGuildConfig } from '../src/utils/config';
import { _loadFromCsvText, _resetCatalog } from '../src/utils/bggCatalog';

const GUILD = 'guild-fbc';
const PAGE_ID = '1593912883797361';
const TOKEN_ENV = `FACEBOOK_PAGE_TOKEN_${PAGE_ID}`;

let tmpDir: string;
let cwdSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-fb-challenge-test-'));
  cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  process.env[TOKEN_ENV] = 'page-token';
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  cwdSpy.mockRestore();
  vi.mocked(console.warn).mockRestore();
  vi.useRealTimers();
  delete process.env[TOKEN_ENV];
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function enableFacebookChallenge(overrides: Record<string, unknown> = {}) {
  await updateGuildConfig(GUILD, {
    facebookChallengeEnabled: true,
    facebookPageId: PAGE_ID,
    discordInviteUrl: 'https://discord.gg/rebels',
    timezone: 'UTC',
    ...overrides,
  });
}

async function seedChallenge(overrides: Partial<FacebookChallenge> = {}): Promise<FacebookChallenge> {
  const created = await createFacebookChallenge(GUILD, {
    weekStart: '2026-08-24',
    pageId: PAGE_ID,
    bggId: '13',
    title: 'Catan',
    clues: ['clue one', 'clue two', 'clue three'],
    boxArtUrls: ['https://img.example/full.jpg'],
    bggLink: 'https://boardgamegeek.com/boardgame/13',
  });
  const posted = await recordFacebookHintPosted(GUILD, created.id, 1, 'hint-post-1');
  return { ...posted!, ...overrides };
}

function comment(id: string, message: string, from?: { id: string; name: string }) {
  return { id, message, ...(from ? { from } : {}) };
}

describe('facebookChallengeBlocker', () => {
  it('explains each missing prerequisite, and returns null when ready', () => {
    expect(facebookChallengeBlocker({}, {})).toContain('turned off');
    expect(facebookChallengeBlocker({ facebookChallengeEnabled: true }, {})).toContain('/admin facebook config');
    expect(facebookChallengeBlocker({ facebookChallengeEnabled: true, facebookPageId: PAGE_ID }, {})).toContain(TOKEN_ENV);
    expect(
      facebookChallengeBlocker({ facebookChallengeEnabled: true, facebookPageId: PAGE_ID }, { [TOKEN_ENV]: 'tok' }),
    ).toBeNull();
  });
});

describe('formatScheduleLabel', () => {
  it('formats the weekday and hour in the guild timezone, not UTC', () => {
    // 22:00 UTC Saturday is 6 PM Saturday in New York (behind UTC).
    expect(formatScheduleLabel(new Date('2026-08-29T22:00:00Z'), 'America/New_York')).toBe('Saturday at 6 PM');
    // ...and 01:00 UTC Sunday is still Saturday 9 PM there.
    expect(formatScheduleLabel(new Date('2026-08-30T01:00:00Z'), 'America/New_York')).toBe('Saturday at 9 PM');
  });
});

describe('judgeGuess', () => {
  beforeEach(() => {
    _resetCatalog();
    _loadFromCsvText(`id,name,yearpublished,rank,bayesaverage,average,usersrated,is_expansion,abstracts_rank
1,Ticket to Ride,2004,50,,,,0,
2,"Ticket to Ride: Europe",2005,80,,,,0,
13,Catan,1995,400,,,,0,
`);
  });

  afterEach(() => _resetCatalog());

  it('accepts the title with the same forgiveness as Discord (case, typos, leading article)', () => {
    const challenge = { title: 'Catan', bggId: '13' };
    expect(judgeGuess('catan', challenge)).toBe('correct');
    // Extra words aren't stripped, but the guess names part of the title — same as Discord.
    expect(judgeGuess('Is it Catan?', challenge)).toBe('close');
    expect(judgeGuess('Catann', challenge)).toBe('correct');
    expect(judgeGuess('Carcassonne', challenge)).toBe('wrong');
  });

  it('calls a guess naming part of the title close (e.g. "Pandemic" for "Pandemic Legacy: Season 2")', () => {
    expect(judgeGuess('Pandemic', { title: 'Pandemic Legacy: Season 2', bggId: '99' })).toBe('close');
  });

  it('asks for the full title when a base-title guess matches several games', () => {
    expect(judgeGuess('Ticket to Ride', { title: 'Ticket to Ride: Europe', bggId: '2' })).toBe('ambiguous');
    expect(judgeGuess('Ticket to Ride Europe', { title: 'Ticket to Ride: Europe', bggId: '2' })).toBe('correct');
  });
});

describe('captions', () => {
  const challenge = {
    clues: ['clue one', 'clue two', 'clue three'] as [string, string, string],
    correctCommentIds: [] as string[],
    title: 'Catan',
    bggLink: 'https://boardgamegeek.com/boardgame/13',
  };

  it('hint captions are cumulative, explain how to play, and credit BGG', () => {
    const caption = buildHintCaption(challenge, 2, 'Saturday at 6 PM', 'https://discord.gg/rebels');
    expect(caption).toContain('Hint 2 of 3');
    expect(caption).toContain('Hint 1: clue one');
    expect(caption).toContain('Hint 2: clue two');
    expect(caption).not.toContain('clue three');
    expect(caption).toContain('Comment your guess below!');
    expect(caption).toContain('Answer revealed Saturday at 6 PM.');
    expect(caption).toContain('https://discord.gg/rebels');
    expect(caption).toContain('https://boardgamegeek.com');
  });

  it('reports the solver count from hint 2 on, but not on hint 1', () => {
    expect(buildHintCaption(challenge, 1, 'x')).not.toContain('solved');
    expect(buildHintCaption(challenge, 2, 'x')).toContain('Nobody has solved it yet');
    expect(buildHintCaption({ ...challenge, correctCommentIds: ['a', 'b'] }, 3, 'x')).toContain('2 correct guesses so far!');
  });

  it('never names the answer in a hint caption', () => {
    expect(buildHintCaption(challenge, 3, 'x', 'https://discord.gg/rebels')).not.toContain('Catan');
  });

  it('omits the Discord line when no invite is configured', () => {
    expect(buildHintCaption(challenge, 1, 'x')).not.toContain('Discord');
    expect(buildRevealCaption(challenge, 'December 12, 2026')).not.toContain('Discord');
  });

  it('reveal caption names the answer, the date, the count, and the BGG link', () => {
    const caption = buildRevealCaption({ ...challenge, correctCommentIds: ['a'] }, 'December 12, 2026', 'https://discord.gg/rebels');
    expect(caption).toContain('The answer was: Catan! (revealed December 12, 2026)');
    expect(caption).toContain('1 correct guess —');
    expect(caption).toContain('https://boardgamegeek.com/boardgame/13');
    expect(buildRevealCaption(challenge, 'December 12, 2026')).toContain('Nobody guessed it this time');
  });
});

describe('formatDateLabel', () => {
  it("dates by the guild's timezone, not UTC", () => {
    // 02:00 UTC on Dec 13 is still the evening of Dec 12 in New York.
    expect(formatDateLabel(new Date('2026-12-13T02:00:00Z'), 'America/New_York')).toBe('December 12, 2026');
    expect(formatDateLabel(new Date('2026-12-13T02:00:00Z'), 'UTC')).toBe('December 13, 2026');
  });
});

describe('fetchBoxArt', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

  afterEach(() => vi.unstubAllGlobals());

  it('falls back to the next URL when the full-size image fails', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes('full') ? new Response('nope', { status: 404 }) : new Response(PNG),
    );
    vi.stubGlobal('fetch', fetchMock);

    const art = await fetchBoxArt(['https://img.example/full.jpg', 'https://img.example/thumb.png']);

    expect(art?.mimeType).toBe('image/png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns null when nothing usable downloads', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>not an image</html>')));
    expect(await fetchBoxArt(['https://img.example/a', 'https://img.example/b'])).toBeNull();
    expect(await fetchBoxArt([])).toBeNull();
  });
});

describe('processChallengeComments', () => {
  it('hides a correct guess, replies ✅, and counts it', async () => {
    const challenge = await seedChallenge();
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('c1', 'Catan')]);

    await processChallengeComments(challenge);

    expect(client.hideComment).toHaveBeenCalledWith('c1', 'page-token');
    expect(client.replyToComment).toHaveBeenCalledWith('c1', 'page-token', REPLY_CORRECT);
    // Hidden before replying, so the answer is never visible alongside the ✅.
    expect(vi.mocked(client.hideComment).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(client.replyToComment).mock.invocationCallOrder[0],
    );
    const saved = await getActiveFacebookChallenge(GUILD);
    expect(saved?.correctCommentIds).toEqual(['c1']);
    expect(saved?.processedCommentIds).toEqual(['c1']);
  });

  it('replies ❌ to a wrong guess without hiding it', async () => {
    const challenge = await seedChallenge();
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('c2', 'Carcassonne')]);

    await processChallengeComments(challenge);

    expect(client.hideComment).not.toHaveBeenCalled();
    expect(client.replyToComment).toHaveBeenCalledWith('c2', 'page-token', REPLY_WRONG);
    expect((await getActiveFacebookChallenge(GUILD))?.correctCommentIds).toEqual([]);
  });

  it('hides a close guess before replying 🔥, without counting it as correct', async () => {
    const challenge = await seedChallenge({ title: 'Pandemic Legacy: Season 2', bggId: '99' });
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('c5', 'Pandemic')]);

    await processChallengeComments(challenge);

    expect(client.hideComment).toHaveBeenCalledWith('c5', 'page-token');
    expect(client.replyToComment).toHaveBeenCalledWith('c5', 'page-token', REPLY_CLOSE);
    expect(vi.mocked(client.hideComment).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(client.replyToComment).mock.invocationCallOrder[0],
    );
    const saved = await getActiveFacebookChallenge(GUILD);
    expect(saved?.correctCommentIds).toEqual([]);
    expect(saved?.processedCommentIds).toEqual(['c5']);
  });

  it('leaves a close guess unprocessed (and silent) when hiding fails, so the next poll retries', async () => {
    const challenge = await seedChallenge({ title: 'Pandemic Legacy: Season 2', bggId: '99' });
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('c6', 'Pandemic')]);
    vi.mocked(client.hideComment).mockRejectedValueOnce(new client.FacebookApiError('nope', 1));

    await processChallengeComments(challenge);

    expect(client.replyToComment).not.toHaveBeenCalled();
    expect((await getActiveFacebookChallenge(GUILD))?.processedCommentIds).toEqual([]);
  });

  it('asks for the full title when a guess is ambiguous', async () => {
    _resetCatalog();
    _loadFromCsvText(`id,name,yearpublished,rank,bayesaverage,average,usersrated,is_expansion,abstracts_rank
1,Ticket to Ride,2004,50,,,,0,
2,"Ticket to Ride: Europe",2005,80,,,,0,
`);
    const challenge = await seedChallenge({ title: 'Ticket to Ride: Europe', bggId: '2' });
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('c3', 'Ticket to Ride')]);

    await processChallengeComments(challenge);

    expect(client.replyToComment).toHaveBeenCalledWith('c3', 'page-token', REPLY_AMBIGUOUS);
    _resetCatalog();
  });

  it('leaves a correct guess unprocessed (and silent) when hiding fails, so the next poll retries', async () => {
    const challenge = await seedChallenge();
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('c4', 'Catan')]);
    vi.mocked(client.hideComment).mockRejectedValueOnce(new client.FacebookApiError('nope', 1));

    await processChallengeComments(challenge);

    expect(client.replyToComment).not.toHaveBeenCalled();
    const saved = await getActiveFacebookChallenge(GUILD);
    expect(saved?.processedCommentIds).toEqual([]);
    expect(saved?.correctCommentIds).toEqual([]);
  });

  it("skips the Page's own comments and comments already handled", async () => {
    const challenge = await seedChallenge({ processedCommentIds: ['old'] });
    vi.mocked(client.getPostComments).mockResolvedValueOnce([
      comment('bot', 'Catan', { id: PAGE_ID, name: 'RuleBook Rebels' }),
      comment('old', 'Catan'),
    ]);

    await processChallengeComments(challenge);

    expect(client.hideComment).not.toHaveBeenCalled();
    expect(client.replyToComment).not.toHaveBeenCalled();
  });

  it('marks text-less comments (stickers, photos) handled without replying', async () => {
    const challenge = await seedChallenge();
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('sticker', '')]);

    await processChallengeComments(challenge);

    expect(client.replyToComment).not.toHaveBeenCalled();
    expect((await getActiveFacebookChallenge(GUILD))?.processedCommentIds).toEqual(['sticker']);
  });

  it('answers guesses oldest first', async () => {
    const challenge = await seedChallenge();
    // The API returns newest first.
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('newer', 'Risk'), comment('older', 'Azul')]);

    await processChallengeComments(challenge);

    expect(vi.mocked(client.replyToComment).mock.calls.map((c) => c[0])).toEqual(['older', 'newer']);
  });

  it('checks every hint post of the cycle', async () => {
    const challenge = await seedChallenge({ hintPostIds: ['hint-post-1', 'hint-post-2'] });

    await processChallengeComments(challenge);

    expect(vi.mocked(client.getPostComments).mock.calls.map((c) => c[0])).toEqual(['hint-post-1', 'hint-post-2']);
  });
});

describe('pollFacebookChallengeComments', () => {
  it('only polls guilds whose Facebook challenge can run and has a posted hint', async () => {
    await seedChallenge();
    await enableFacebookChallenge({ facebookChallengeEnabled: false });

    await pollFacebookChallengeComments();
    expect(client.getPostComments).not.toHaveBeenCalled();

    await enableFacebookChallenge();
    await pollFacebookChallengeComments();
    expect(client.getPostComments).toHaveBeenCalledWith('hint-post-1', 'page-token');
  });
});

describe('checkAndAdvanceFacebookChallenges', () => {
  // Default schedule: hint 1 Monday 8am, hint 2 Wednesday 8am, hint 3 Friday
  // 8am, reveal Saturday 6pm — 2026-08-24 is a Monday. The current period is
  // read from the wall clock (see decideChallengeStep), so the clock is faked
  // to match each test's `now`.
  const MONDAY_8AM = new Date('2026-08-24T08:00:00Z').getTime();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(MONDAY_8AM);
  });

  it('does nothing when the Facebook challenge is off', async () => {
    await enableFacebookChallenge({ facebookChallengeEnabled: false });
    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);
    expect(client.createPagePhotoPost).not.toHaveBeenCalled();
  });

  it("starts a cycle at hint 1's moment, avoiding Discord's game, and posts hint 1", async () => {
    await enableFacebookChallenge();
    await createWeeklyChallenge(GUILD, {
      weekStart: '2026-08-24',
      bggId: '822',
      title: 'Carcassonne',
      clues: ['a', 'b', 'c'],
      thumbnail: null,
      bggLink: '',
      channelId: 'channel-1',
    });

    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);

    const excluded = vi.mocked(selectChallengeGame).mock.calls[0][0];
    expect(excluded.has('822')).toBe(true);
    expect(client.createPagePhotoPost).toHaveBeenCalledWith(
      PAGE_ID,
      'page-token',
      expect.stringContaining('Hint 1 of 3'),
      expect.any(Buffer),
      'challenge-hint.png',
    );
    const [saved] = await getFacebookChallengesForGuild(GUILD);
    expect(saved).toMatchObject({ weekStart: '2026-08-24', bggId: '13', hintsPostedCount: 1, hintPostIds: ['page_post-1'] });
    expect(saved.boxArtUrls).toEqual(['https://img.example/full.jpg', 'https://img.example/thumb.jpg']);
  });

  it("doesn't start a second cycle in the same period", async () => {
    await enableFacebookChallenge();
    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);
    await checkAndAdvanceFacebookChallenges(MONDAY_8AM + 60_000);
    expect(await getFacebookChallengesForGuild(GUILD)).toHaveLength(1);
  });

  it('posts hint 2 on schedule', async () => {
    await enableFacebookChallenge();
    await seedChallenge();

    await checkAndAdvanceFacebookChallenges(new Date('2026-08-26T08:00:00Z').getTime());

    expect(client.createPagePhotoPost).toHaveBeenCalledWith(
      PAGE_ID,
      'page-token',
      expect.stringContaining('Hint 2 of 3'),
      expect.any(Buffer),
      'challenge-hint.png',
    );
    expect((await getActiveFacebookChallenge(GUILD))?.hintsPostedCount).toBe(2);
  });

  it('gives the hint card the locked hints still to come, their unlock times, and the Discord invite', async () => {
    await enableFacebookChallenge();
    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);

    expect(vi.mocked(renderHintCard).mock.calls[0][0]).toMatchObject({
      hintIndex: 1,
      upcoming: [
        { index: 2, unlockLabel: 'Wednesday at 8 AM' },
        { index: 3, unlockLabel: 'Friday at 8 AM' },
      ],
      revealLabel: 'Saturday at 6 PM',
      discordUrl: 'https://discord.gg/rebels',
    });
  });

  it('reveals on schedule, after settling outstanding guesses', async () => {
    await enableFacebookChallenge();
    const challenge = await seedChallenge();
    await recordFacebookHintPosted(GUILD, challenge.id, 3, 'hint-post-3');
    vi.mocked(client.getPostComments).mockResolvedValueOnce([comment('late', 'Catan')]);

    await checkAndAdvanceFacebookChallenges(new Date('2026-08-29T18:00:00Z').getTime());

    expect(vi.mocked(renderRevealCard).mock.calls[0][0].correctCount).toBe(1);
    expect(client.createPagePhotoPost).toHaveBeenCalledWith(
      PAGE_ID,
      'page-token',
      expect.stringContaining('The answer was: Catan!'),
      expect.any(Buffer),
      'challenge-reveal.png',
    );
    const [saved] = await getFacebookChallengesForGuild(GUILD);
    expect(saved).toMatchObject({ revealed: true, revealPostId: 'page_post-1' });
  });

  it('retries a failed normal reveal next time instead of marking it revealed', async () => {
    await enableFacebookChallenge();
    const challenge = await seedChallenge();
    await recordFacebookHintPosted(GUILD, challenge.id, 3, 'hint-post-3');
    vi.mocked(client.createPagePhotoPost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));

    await checkAndAdvanceFacebookChallenges(new Date('2026-08-29T18:00:00Z').getTime());

    expect((await getActiveFacebookChallenge(GUILD))?.revealed).toBe(false);
  });

  it("is skipped (with a log, not an error) when the Page's token is missing", async () => {
    await enableFacebookChallenge();
    delete process.env[TOKEN_ENV];

    await expect(checkAndAdvanceFacebookChallenges(MONDAY_8AM)).resolves.not.toThrow();

    expect(client.createPagePhotoPost).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(TOKEN_ENV), '');
  });
});

describe('postFacebookReveal force mode', () => {
  it('marks a stale cycle revealed even when the reveal post fails, so the next cycle can start', async () => {
    await enableFacebookChallenge();
    const challenge = await seedChallenge();
    vi.mocked(client.createPagePhotoPost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));

    await postFacebookReveal(challenge, await getGuildConfig(GUILD), true);

    const [saved] = await getFacebookChallengesForGuild(GUILD);
    expect(saved).toMatchObject({ revealed: true, revealPostId: null });
  });

  it('dates the reveal card and caption with the posting date in the guild timezone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T02:00:00Z')); // still Dec 12 in New York
    await enableFacebookChallenge({ timezone: 'America/New_York' });
    const challenge = await seedChallenge();

    await postFacebookReveal(challenge, await getGuildConfig(GUILD));

    expect(vi.mocked(renderRevealCard).mock.calls[0][0].dateLabel).toBe('December 12, 2026');
    expect(vi.mocked(client.createPagePhotoPost).mock.calls[0][2]).toContain('(revealed December 12, 2026)');
  });
});

describe('cleaning up the previous cycle when a new one starts (cleanup_old_posts)', () => {
  const MONDAY_8AM = new Date('2026-08-24T08:00:00Z').getTime();

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(MONDAY_8AM);
    // Last week's cycle: three hint posts and a reveal post.
    const last = await createFacebookChallenge(GUILD, {
      weekStart: '2026-08-17',
      pageId: PAGE_ID,
      bggId: '822',
      title: 'Carcassonne',
      clues: ['a', 'b', 'c'],
      boxArtUrls: [],
      bggLink: '',
    });
    for (const i of [1, 2, 3] as const) await recordFacebookHintPosted(GUILD, last.id, i, `old-hint-${i}`);
    await revealFacebookChallenge(GUILD, last.id, 'old-reveal');
  });

  it("deletes the previous cycle's hint posts but keeps its reveal post", async () => {
    await enableFacebookChallenge({ challengeCleanupOldPosts: true });

    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);

    expect(vi.mocked(client.deletePagePost).mock.calls.map((c) => c[0])).toEqual(['old-hint-1', 'old-hint-2', 'old-hint-3']);
    expect(client.createPagePhotoPost).toHaveBeenCalledTimes(1); // the new hint 1 still posts
  });

  it('deletes nothing when the setting is off', async () => {
    await enableFacebookChallenge({ challengeCleanupOldPosts: false });

    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);

    expect(client.deletePagePost).not.toHaveBeenCalled();
  });

  it("doesn't let a failed delete block the new cycle", async () => {
    await enableFacebookChallenge({ challengeCleanupOldPosts: true });
    vi.mocked(client.deletePagePost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));

    await checkAndAdvanceFacebookChallenges(MONDAY_8AM);

    expect(client.deletePagePost).toHaveBeenCalledTimes(3);
    expect((await getActiveFacebookChallenge(GUILD))?.hintsPostedCount).toBe(1);
  });
});
