import { readJson, writeJson } from './db';

const FILE = 'facebook_challenges.json';

// One cycle of the anonymous Facebook "Guess the Board Game" challenge (see
// src/social/facebookChallenge.ts). Separate from the Discord challenge's
// WeeklyChallenge: a different game, posts on a Facebook Page rather than a
// channel, and no per-player scoring — Facebook only reveals commenters'
// identities to apps with Advanced Access, so guesses are counted, not
// attributed.
export interface FacebookChallenge {
  id: string; // `${guildId}-fb-${weekStart}`
  guildId: string;
  weekStart: string; // same period key as the Discord challenge's weekStart
  pageId: string; // the Page this cycle posts to, fixed at creation
  bggId: string;
  title: string;
  clues: [string, string, string];
  // Box art for the reveal card, best first: BGG's full-size image, then its
  // small thumbnail (cache-fallback picks may only have the latter).
  boxArtUrls: string[];
  bggLink: string;
  hintsPostedCount: 0 | 1 | 2 | 3;
  hintPostIds: string[];
  revealed: boolean;
  revealPostId: string | null;
  // Every guess comment already handled (replied to and, if correct,
  // hidden), so a poll never answers the same comment twice.
  processedCommentIds: string[];
  // Correct guess comments — their count is what the posts report, since
  // the guessers themselves can't be identified.
  correctCommentIds: string[];
}

type Store = Record<string, FacebookChallenge[]>;

function load(): Promise<Store> {
  return readJson<Store>(FILE, {});
}

function save(store: Store): Promise<void> {
  return writeJson(FILE, store);
}

async function updateChallenge(
  guildId: string,
  challengeId: string,
  mutate: (c: FacebookChallenge) => void,
): Promise<FacebookChallenge | undefined> {
  const store = await load();
  const challenge = (store[guildId] ?? []).find((c) => c.id === challengeId);
  if (!challenge) return undefined;
  mutate(challenge);
  await save(store);
  return challenge;
}

export async function getFacebookChallengesForGuild(guildId: string): Promise<FacebookChallenge[]> {
  return (await load())[guildId] ?? [];
}

// At most one unrevealed cycle per guild, same as the Discord challenge.
export async function getActiveFacebookChallenge(guildId: string): Promise<FacebookChallenge | undefined> {
  return (await getFacebookChallengesForGuild(guildId)).find((c) => !c.revealed);
}

// Refuses a duplicate id for the same reason createWeeklyChallenge does — a
// second record for the same period would silently orphan one of them.
export async function createFacebookChallenge(
  guildId: string,
  data: Pick<FacebookChallenge, 'weekStart' | 'pageId' | 'bggId' | 'title' | 'clues' | 'boxArtUrls' | 'bggLink'>,
): Promise<FacebookChallenge> {
  const store = await load();
  const challenges = store[guildId] ?? [];
  const id = `${guildId}-fb-${data.weekStart}`;
  if (challenges.some((c) => c.id === id)) {
    throw new Error(`Refusing to create a duplicate Facebook challenge ${id} — one already exists for this period.`);
  }
  const challenge: FacebookChallenge = {
    ...data,
    id,
    guildId,
    hintsPostedCount: 0,
    hintPostIds: [],
    revealed: false,
    revealPostId: null,
    processedCommentIds: [],
    correctCommentIds: [],
  };
  challenges.push(challenge);
  store[guildId] = challenges;
  await save(store);
  return challenge;
}

export function recordFacebookHintPosted(
  guildId: string,
  challengeId: string,
  hintIndex: 1 | 2 | 3,
  postId: string,
): Promise<FacebookChallenge | undefined> {
  return updateChallenge(guildId, challengeId, (c) => {
    c.hintsPostedCount = hintIndex;
    c.hintPostIds.push(postId);
  });
}

// Records the outcome of handling a batch of guess comments. Idempotent per
// comment id, so a retried batch can't double-count a correct guess.
export function recordFacebookGuesses(
  guildId: string,
  challengeId: string,
  processed: string[],
  correct: string[],
): Promise<FacebookChallenge | undefined> {
  return updateChallenge(guildId, challengeId, (c) => {
    for (const id of processed) if (!c.processedCommentIds.includes(id)) c.processedCommentIds.push(id);
    for (const id of correct) if (!c.correctCommentIds.includes(id)) c.correctCommentIds.push(id);
  });
}

export function revealFacebookChallenge(
  guildId: string,
  challengeId: string,
  postId?: string,
): Promise<FacebookChallenge | undefined> {
  return updateChallenge(guildId, challengeId, (c) => {
    c.revealed = true;
    if (postId) c.revealPostId = postId;
  });
}

// bggIds used on this guild's Facebook track in the last `weeks` weeks.
export async function getRecentFacebookGameIds(guildId: string, weeks = 52): Promise<Set<string>> {
  const cutoff = Date.now() - weeks * 7 * 24 * 60 * 60 * 1000;
  return new Set(
    (await getFacebookChallengesForGuild(guildId))
      .filter((c) => new Date(c.weekStart).getTime() >= cutoff)
      .map((c) => c.bggId),
  );
}
