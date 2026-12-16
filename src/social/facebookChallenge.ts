// The Facebook "Guess the Board Game" challenge: a second, anonymous run of
// the Discord challenge (src/utils/boardGameChallenge.ts) on the guild's
// Facebook Page — its own game, the same schedule, guesses made as comments.
//
// Anonymous by necessity: with Standard Access, the Graph API returns a
// comment's author only for people with a role on the Meta app, so there's no
// per-player scoring or leaderboard here. Correct guesses are counted, hidden
// (hidden comments stay visible to their author and the author's friends, and
// so do replies under them — verified against the live API 2026-12-12), and
// confirmed with a ✅ reply only the guesser can see.
//
// Comments are polled (see pollFacebookChallengeComments) rather than
// delivered by webhook: development-mode Meta apps only receive webhooks for
// people with a role on the app, i.e. not the players.
import { GuildConfig, getGuildConfig, getGuildIdsWithConfig } from '../utils/config';
import {
  GuessVerdict,
  decideChallengeStep,
  generateClues,
  judgeChallengeGuess,
  challengeStageInstant,
  selectChallengeGame,
} from '../utils/boardGameChallenge';
import { getChallengesForGuild as getDiscordChallenges } from '../utils/boardGameChallengeStorage';
import {
  FacebookChallenge,
  createFacebookChallenge,
  getActiveFacebookChallenge,
  getFacebookChallengesForGuild,
  getRecentFacebookGameIds,
  recordFacebookGuesses,
  recordFacebookHintPosted,
  revealFacebookChallenge,
} from '../utils/facebookChallengeStorage';
import {
  FacebookApiError,
  PageComment,
  createPagePhotoPost,
  deletePagePost,
  getPostComments,
  hideComment,
  replyToComment,
} from './facebookClient';
import { facebookTokenEnvVar, getFacebookPageToken } from './facebookPublisher';
import { detectLogoMimeType, loadFlyerLogo } from '../flyer/eventFlyer';
import { ChallengeImage, correctGuessesLabel, renderHintCard, renderRevealCard } from '../flyer/challengeCard';

export const FACEBOOK_CHALLENGE_POLL_MS = 60_000;

export const REPLY_CORRECT = '✅ Correct! Your guess is hidden so it stays a secret until the reveal.';
export const REPLY_CLOSE =
  "🔥 So close! Part of your guess is right — keep going! Your comment is hidden so nobody else gets a head start.";
export const REPLY_WRONG = '❌ Not it — keep guessing!';
export const REPLY_AMBIGUOUS = '🤔 That could be more than one game — comment again with the full title!';

// BGG's full-size images are originals straight from uploaders and can be
// large; anything over this falls back to the next (smaller) URL.
const BOX_ART_MAX_BYTES = 15 * 1024 * 1024;
const BOX_ART_TIMEOUT_MS = 15_000;

function log(message: string, err?: unknown): void {
  console.warn(`[FacebookChallenge] ${message}`, err ?? '');
}

// Why the Facebook challenge can't run for this guild right now, or null if it can.
export function facebookChallengeBlocker(
  config: Pick<GuildConfig, 'facebookChallengeEnabled' | 'facebookPageId'>,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (!config.facebookChallengeEnabled) return 'the Facebook challenge is turned off';
  if (!config.facebookPageId) return 'no Facebook Page is connected (`/admin facebook config`)';
  if (!getFacebookPageToken(config.facebookPageId, env)) {
    return `the \`${facebookTokenEnvVar(config.facebookPageId)}\` env var isn't set`;
  }
  return null;
}

// "Saturday at 6 PM" in the guild's timezone — stages only ever fire on the hour.
export function formatScheduleLabel(instant: Date, timeZone: string): string {
  const weekday = instant.toLocaleDateString('en-US', { weekday: 'long', timeZone });
  const hour = instant.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true, timeZone });
  return `${weekday} at ${hour}`;
}

// The shared Discord/Facebook verdict (see judgeChallengeGuess). Facebook has
// no dropdown for the Discord version's "which did you mean?" prompt, so an
// ambiguous base-title guess just gets asked for the full title instead.
export function judgeGuess(guess: string, challenge: Pick<FacebookChallenge, 'title' | 'bggId'>): GuessVerdict {
  return judgeChallengeGuess(guess, challenge).verdict;
}

export function buildHintCaption(
  challenge: Pick<FacebookChallenge, 'clues' | 'correctCommentIds'>,
  hintIndex: 1 | 2 | 3,
  revealLabel: string,
  inviteUrl?: string,
): string {
  const lines = [`🎲 Guess the Board Game — Hint ${hintIndex} of 3`, ''];
  challenge.clues.slice(0, hintIndex).forEach((clue, i) => lines.push(`Hint ${i + 1}: ${clue}`));
  lines.push('');
  if (hintIndex > 1) {
    const count = challenge.correctCommentIds.length;
    lines.push(count === 0 ? "Nobody has solved it yet — here's another hint!" : `${correctGuessesLabel(count)}!`);
  }
  lines.push(
    "💬 Comment your guess below! Correct guesses are hidden so nobody gets spoiled, and you'll get a ✅ reply.",
    `⏰ Answer revealed ${revealLabel}.`,
  );
  if (inviteUrl) lines.push('', `🏆 Want points and a leaderboard? Play the Discord version: ${inviteUrl}`);
  lines.push('', 'Game data from BoardGameGeek — https://boardgamegeek.com');
  return lines.join('\n');
}

// "December 12, 2026" in the guild's timezone — dates the reveal posts, which
// stay on the Page as a record of past challenges.
export function formatDateLabel(instant: Date, timeZone: string): string {
  return instant.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone });
}

export function buildRevealCaption(
  challenge: Pick<FacebookChallenge, 'title' | 'bggLink' | 'correctCommentIds'>,
  dateLabel: string,
  inviteUrl?: string,
): string {
  const count = challenge.correctCommentIds.length;
  const solved =
    count === 0 ? 'Nobody guessed it this time' : `${count} correct guess${count === 1 ? '' : 'es'} — nice work`;
  const lines = [
    `🎉 The answer was: ${challenge.title}! (revealed ${dateLabel})`,
    '',
    `${solved}. Thanks for playing — a new challenge starts next cycle.`,
    '',
    `More about this game on BoardGameGeek: ${challenge.bggLink}`,
  ];
  if (inviteUrl) lines.push('', `🏆 Want points and a leaderboard? Play the Discord version: ${inviteUrl}`);
  return lines.join('\n');
}

// Best-effort download of the BGG box art for the reveal card: tries each URL
// in order (full-size first) and returns null — the card renders without art —
// if none works.
export async function fetchBoxArt(urls: string[]): Promise<ChallengeImage | null> {
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(BOX_ART_TIMEOUT_MS) });
      if (!res.ok) continue;
      const data = Buffer.from(await res.arrayBuffer());
      if (data.length > BOX_ART_MAX_BYTES) continue;
      const mimeType = detectLogoMimeType(data);
      if (mimeType) return { data, mimeType };
    } catch (err) {
      log(`Could not download box art ${url}`, err);
    }
  }
  return null;
}

// ── Posting ───────────────────────────────────────────────────────────────────

function tokenFor(challenge: FacebookChallenge): string {
  const token = getFacebookPageToken(challenge.pageId);
  if (!token) throw new Error(`no access token for Facebook Page ${challenge.pageId} (${facebookTokenEnvVar(challenge.pageId)})`);
  return token;
}

export async function postFacebookHint(
  challenge: FacebookChallenge,
  hintIndex: 1 | 2 | 3,
  config: GuildConfig,
): Promise<void> {
  const label = (stage: 2 | 3 | 'reveal') =>
    formatScheduleLabel(challengeStageInstant(config, challenge.weekStart, stage), config.timezone);
  const revealLabel = label('reveal');
  const upcoming = ([2, 3] as const).filter((i) => i > hintIndex).map((index) => ({ index, unlockLabel: label(index) }));
  const image = await renderHintCard({
    hintIndex,
    clues: challenge.clues.slice(0, hintIndex),
    upcoming,
    revealLabel,
    logo: await loadFlyerLogo(config),
    discordUrl: config.discordInviteUrl || undefined,
  });
  const caption = buildHintCaption(challenge, hintIndex, revealLabel, config.discordInviteUrl);
  const { postId } = await createPagePhotoPost(challenge.pageId, tokenFor(challenge), caption, image, 'challenge-hint.png');
  await recordFacebookHintPosted(challenge.guildId, challenge.id, hintIndex, postId);
}

// `force` is the stale-challenge safety net: the cycle is marked revealed even
// if the reveal post fails, so a persistent Facebook problem can't block every
// future cycle. A normal reveal that fails is simply retried next hour.
export async function postFacebookReveal(
  challenge: FacebookChallenge,
  config: GuildConfig,
  force = false,
): Promise<void> {
  // Settle any guesses still waiting so the reported count is final.
  await processChallengeComments(challenge).catch((err) => log(`Final comment check failed for ${challenge.id}`, err));
  const latest = (await getFacebookChallengesForGuild(challenge.guildId)).find((c) => c.id === challenge.id) ?? challenge;

  try {
    // The actual posting date, which also stays right for a late (catch-up) reveal.
    const dateLabel = formatDateLabel(new Date(), config.timezone);
    const image = await renderRevealCard({
      title: latest.title,
      dateLabel,
      boxArt: await fetchBoxArt(latest.boxArtUrls),
      correctCount: latest.correctCommentIds.length,
      logo: await loadFlyerLogo(config),
      discordUrl: config.discordInviteUrl || undefined,
    });
    const caption = buildRevealCaption(latest, dateLabel, config.discordInviteUrl);
    const { postId } = await createPagePhotoPost(latest.pageId, tokenFor(latest), caption, image, 'challenge-reveal.png');
    await revealFacebookChallenge(latest.guildId, latest.id, postId);
  } catch (err) {
    if (!force) throw err;
    log(`Reveal post failed for ${latest.id} — marking it revealed anyway so the next cycle can start`, err);
    await revealFacebookChallenge(latest.guildId, latest.id);
  }
}

// Graph API "invalid parameter" — what deleting an already-deleted post returns.
const OBJECT_MISSING_CODE = 100;

// The Facebook side of the guild's cleanup_old_posts setting (see the Discord
// challenge's cleanupPreviousChallengePosts): when a new cycle starts, deletes
// the immediately preceding cycle's hint posts. Unlike Discord, the reveal post
// is kept — it's the post people engage with most, and deleting it would lose
// that history from the Page. Best-effort: a failed delete is logged and
// skipped, never blocking the new cycle.
async function cleanupPreviousFacebookHints(guildId: string): Promise<void> {
  const previous = (await getFacebookChallengesForGuild(guildId))
    .filter((c) => c.revealed)
    .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))[0];
  if (!previous || previous.hintPostIds.length === 0) return;

  const token = getFacebookPageToken(previous.pageId);
  if (!token) {
    log(`Can't clean up ${previous.id}'s hint posts — no token for Page ${previous.pageId}`);
    return;
  }
  for (const postId of previous.hintPostIds) {
    try {
      await deletePagePost(postId, token);
    } catch (err) {
      if (!(err instanceof FacebookApiError && err.code === OBJECT_MISSING_CODE)) {
        log(`Failed to delete old hint post ${postId} for guild ${guildId}`, err);
      }
    }
  }
}

async function startFacebookChallenge(guildId: string, config: GuildConfig, periodStart: string): Promise<void> {
  // Never the game Discord is running: its active challenge and anything it
  // started this period (Discord's schedule check runs first each tick — see
  // ready.ts — so a same-tick Discord pick is already recorded).
  const discordGames = (await getDiscordChallenges(guildId))
    .filter((c) => !c.revealed || c.weekStart === periodStart)
    .map((c) => c.bggId);
  const exclude = new Set([...(await getRecentFacebookGameIds(guildId)), ...discordGames]);

  const game = await selectChallengeGame(exclude);
  if (!game) {
    log(`No BGG catalog entries available — skipping guild ${guildId}`);
    return;
  }
  if (config.challengeCleanupOldPosts) await cleanupPreviousFacebookHints(guildId);
  const challenge = await createFacebookChallenge(guildId, {
    weekStart: periodStart,
    pageId: config.facebookPageId!,
    bggId: game.id,
    title: game.name,
    clues: generateClues(game),
    boxArtUrls: [game.image, game.thumbnail].filter((u): u is string => Boolean(u)),
    bggLink: game.bggLink,
  });
  await postFacebookHint(challenge, 1, config);
}

// Hourly, right after the Discord challenge's own check (see ready.ts) —
// applies the shared schedule (decideChallengeStep) to the Facebook track.
export async function checkAndAdvanceFacebookChallenges(now = Date.now()): Promise<void> {
  for (const guildId of await getGuildIdsWithConfig()) {
    const config = await getGuildConfig(guildId);
    if (!config.facebookChallengeEnabled) continue;
    const blocker = facebookChallengeBlocker(config);
    if (blocker) {
      log(`Skipping guild ${guildId}: ${blocker}`);
      continue;
    }

    try {
      const active = await getActiveFacebookChallenge(guildId);
      const startedPeriods = new Set((await getFacebookChallengesForGuild(guildId)).map((c) => c.weekStart));
      const step = decideChallengeStep(config, active, startedPeriods, now);

      if (step.kind === 'start') await startFacebookChallenge(guildId, config, step.periodStart);
      else if (step.kind === 'hint') await postFacebookHint(active!, step.index, config);
      else if (step.kind === 'reveal') await postFacebookReveal(active!, config);
      else if (step.kind === 'force-reveal') await postFacebookReveal(active!, config, true);
    } catch (err) {
      log(`Schedule check failed for guild ${guildId}`, err);
    }
  }
}

// ── Guesses ───────────────────────────────────────────────────────────────────

// The verdicts whose comment gives away part of the answer, so it's hidden
// (visible only to its author and their friends) before the bot replies —
// a public "close!" under "Pandemic" would tip off everyone reading.
const HIDDEN_VERDICTS: ReadonlySet<GuessVerdict> = new Set(['correct', 'close']);

const REPLIES: Record<GuessVerdict, string> = {
  correct: REPLY_CORRECT,
  close: REPLY_CLOSE,
  ambiguous: REPLY_AMBIGUOUS,
  wrong: REPLY_WRONG,
};

// Answers every not-yet-handled guess comment on the challenge's hint posts.
// A correct or close guess is only replied to once it's confirmed hidden — if
// hiding fails, the comment is left unprocessed and retried next poll, rather
// than replying (which would draw attention to a still-visible answer).
export async function processChallengeComments(challenge: FacebookChallenge): Promise<void> {
  const token = tokenFor(challenge);
  const seen = new Set(challenge.processedCommentIds);
  const processed: string[] = [];
  const correct: string[] = [];

  for (const postId of challenge.hintPostIds) {
    const comments: PageComment[] = await getPostComments(postId, token);
    // Oldest first, so replies go out in the order people guessed.
    const fresh = comments.filter((c) => !seen.has(c.id) && c.from?.id !== challenge.pageId).reverse();

    for (const comment of fresh) {
      const guess = comment.message?.trim() ?? '';
      if (!guess) {
        processed.push(comment.id); // a sticker/photo-only comment isn't a guess
        continue;
      }
      const verdict = judgeGuess(guess, challenge);
      if (HIDDEN_VERDICTS.has(verdict)) {
        try {
          await hideComment(comment.id, token);
        } catch (err) {
          log(`Could not hide ${verdict} guess ${comment.id} — will retry next poll`, err);
          continue;
        }
      }
      if (verdict === 'correct') correct.push(comment.id);
      await replyToComment(comment.id, token, REPLIES[verdict]).catch((err) =>
        log(`Could not reply to ${verdict} guess ${comment.id}`, err),
      );
      processed.push(comment.id);
    }
  }

  if (processed.length > 0) await recordFacebookGuesses(challenge.guildId, challenge.id, processed, correct);
}

let polling = false;

// Every FACEBOOK_CHALLENGE_POLL_MS (see ready.ts). Skips a tick rather than
// overlapping a slow previous one, so a comment is never handled twice.
export async function pollFacebookChallengeComments(): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    for (const guildId of await getGuildIdsWithConfig()) {
      const config = await getGuildConfig(guildId);
      if (facebookChallengeBlocker(config)) continue;
      const active = await getActiveFacebookChallenge(guildId);
      if (!active || active.hintsPostedCount === 0) continue;
      await processChallengeComments(active).catch((err) => log(`Comment check failed for ${active.id}`, err));
    }
  } finally {
    polling = false;
  }
}
