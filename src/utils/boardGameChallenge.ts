import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { getBGGGame, weightTag, BGGGame } from './bgg';
import {
  getTopRankedGames,
  editDistanceAtMost,
  searchCatalog,
  isCatalogLoaded,
  getCatalogEntryById,
  BGGCatalogEntry,
} from './bggCatalog';
import { buildBggAttachment } from './gameEmbeds';
import { getGuildConfig, getGuildIdsWithConfig, updateGuildConfig, GuildConfig } from './config';
import { pinWithRetry } from './discordPin';
import { mondayOfWeekInTimeZone, todayInTimeZone, zonedTimeToUtc } from './timezone';
import { GameInfo, loadGameInfos, applyBGGDataToGameInfo } from './libraryStorage';
import {
  WeeklyChallenge,
  LeaderboardEntry,
  getActiveChallenge,
  getChallengesForGuild,
  createWeeklyChallenge,
  recordHintPosted,
  revealChallenge,
  recordCorrectGuess,
  getRecentGameIds,
  getLeaderboard,
  updateChallengeChannel,
} from './boardGameChallengeStorage';
import { getActiveFacebookChallenge } from './facebookChallengeStorage';

// Degraded stand-in for a live BGG lookup, built from whatever a past
// successful lookup (this function's own writeback below, /library add,
// /game, or an admin backfill) already cached for this game. Older cache
// entries from before categories/mechanics/designers/publishers were
// tracked will still be missing them — generateClues already treats each
// fact as optional, so those hints are just quietly skipped rather than
// mislabeled.
function buildBGGGameFromCache(info: GameInfo): BGGGame {
  return {
    id: info.objectid!,
    name: info.gameName,
    bggLink: `https://boardgamegeek.com/boardgame/${info.objectid}`,
    minPlayers: info.minPlayers ?? 1,
    maxPlayers: info.maxPlayers ?? info.minPlayers ?? 1,
    suggestedPlayers: info.bestPlayers ?? info.minPlayers ?? 2,
    minPlaytime: info.playTime ?? 0,
    maxPlaytime: info.playTime ?? 0,
    weight: info.weight ?? null,
    thumbnail: info.thumbnail ?? null,
    expansions: (info.bggExpansions ?? []).map((name) => ({ id: '', name })),
    tags: info.tags ?? [],
    categories: info.categories ?? [],
    mechanics: info.mechanics ?? [],
    howToPlayUrl: info.howToPlayUrl ?? null,
    yearPublished: info.yearPublished ?? null,
    designers: info.designers ?? [],
    publishers: info.publishers ?? [],
  };
}

// Picks a random previously-cached game when BGG itself is unreachable —
// deliberately scans *every* cached game (from /library add and /game
// lookups across all guilds, and this module's own writeback below), not
// just the top-500 pool a live pick draws from: the top-500 pool only
// overlaps that cache by chance (observed as low as ~1% before the
// writeback existed), so restricting the fallback to it would almost always
// come up empty. A cached game from someone's real library is a perfectly
// fine substitute during an outage — better than no challenge at all — even
// though it isn't necessarily one of BGG's top-ranked titles.
async function pickFromCache(excludeIds: Set<string>): Promise<BGGGame | undefined> {
  const candidates = (await loadGameInfos()).filter((i) => !!i.objectid && !excludeIds.has(i.objectid!));
  if (candidates.length === 0) return undefined;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  return buildBGGGameFromCache(pick);
}

// Persists a successful live pick into the same cache pickFromCache reads
// from, so the top-500 pool's fallback coverage grows on its own from
// normal weekly operation — no separate backfill needed, though
// /admin library backfilltop can still jump-start it. Best-effort: a
// caching failure here should never block the challenge that just
// succeeded.
async function cacheGameForFallback(game: BGGGame): Promise<void> {
  try {
    const existing = (await loadGameInfos()).find((i) => i.objectid === game.id);
    await applyBGGDataToGameInfo(
      existing ?? { gameName: game.name, objectid: game.id, updatedAt: new Date().toISOString() },
      game,
      true,
    );
  } catch (err) {
    console.warn(`[BoardGameChallenge] Failed to cache ${game.id} for future fallback use:`, err);
  }
}

// Picks a random game from BGG's top-ranked pool that this guild hasn't
// played recently — each guild gets its own independent pick (not synced
// across servers) so a member active in multiple opted-in servers can't
// spoil the answer for one server by discussing it in another. If BGG
// itself is unreachable (see the retry handling in bgg.ts — this only fires
// once that's already been exhausted), falls back to some other
// previously-cached game rather than failing the whole cycle outright.
// `alsoExclude` lets a caller rule out games beyond this guild's own Discord
// history — e.g. the game currently running on the guild's Facebook challenge
// (see src/social/facebookChallenge.ts), so the two never share an answer.
export async function selectWeeklyGame(
  guildId: string,
  alsoExclude: ReadonlySet<string> = new Set(),
): Promise<BGGGame | undefined> {
  const recentIds = await getRecentGameIds(guildId, 52);
  return selectChallengeGame(new Set([...recentIds, ...alsoExclude]));
}

// The pick itself, for any challenge track: a random top-ranked game not in
// `excludeIds`, with the cache fallback described above.
export async function selectChallengeGame(excludeIds: ReadonlySet<string>): Promise<BGGGame | undefined> {
  const pool = getTopRankedGames(500);
  if (pool.length === 0) return undefined;

  const eligible = pool.filter((g) => !excludeIds.has(g.id));
  const candidates = eligible.length > 0 ? eligible : pool; // pool exhausted — allow repeats rather than stall forever

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  try {
    const game = await getBGGGame(pick.id);
    await cacheGameForFallback(game);
    return game;
  } catch (err) {
    console.warn(`[BoardGameChallenge] Live BGG lookup failed for ${pick.id}, falling back to cached game info:`, err);
    return pickFromCache(new Set(excludeIds));
  }
}

function playerRangeText(game: BGGGame): string {
  return game.minPlayers === game.maxPlayers
    ? `${game.minPlayers} players`
    : `${game.minPlayers}–${game.maxPlayers} players`;
}

function playtimeRangeText(game: BGGGame): string {
  return game.minPlaytime === game.maxPlaytime
    ? `~${game.minPlaytime} min`
    : `~${game.minPlaytime}–${game.maxPlaytime} min`;
}

// Three tiers, each holding up to 3 facts and progressing vaguest → most
// specific, built entirely from BGG metadata — never the title or thumbnail:
//   1. player count, duration, genre/category — broad "what kind of game is this"
//   2. mechanics, weight/complexity, best player count — how it actually plays
//   3. year released, designer(s), publisher — specific enough to place it
// Best-effort throughout: an individual fact is simply omitted when BGG has
// no data for it (e.g. no categories tagged), so a thinly-documented game
// still gets a usable (if shorter) hint instead of an error. Hint 1's first
// two facts (player count, duration) always have a value — bgg.ts defaults
// min/max players/playtime rather than leaving them null — so hint 1 is
// never empty even when genre data is missing; likewise hint 2's "best with"
// fact always has a value. Hint 3 can end up empty for a very
// thinly-documented catalog entry (no year/designer/publisher on file), so it
// alone keeps a fallback line.
export function generateClues(game: BGGGame): [string, string, string] {
  const clue1Facts = [
    playerRangeText(game),
    playtimeRangeText(game),
    game.categories.length > 0 ? `${game.categories.join('/')} genre` : null,
  ].filter((f): f is string => f !== null);
  const clue1 = clue1Facts.join(' • ');

  const clue2Facts = [
    game.mechanics.length > 0 ? `Mechanics: ${game.mechanics.join(', ')}` : null,
    game.weight ? `${weightTag(game.weight)} weight/complexity` : null,
    `Best with ${game.suggestedPlayers} player${game.suggestedPlayers === 1 ? '' : 's'}`,
  ].filter((f): f is string => f !== null);
  const clue2 = clue2Facts.join(' • ');

  const clue3Facts = [
    game.yearPublished ? `Released in ${game.yearPublished}` : null,
    game.designers.length > 0 ? `Designed by ${game.designers.join(', ')}` : null,
    game.publishers.length > 0 ? `Published by ${game.publishers[0]}` : null,
  ].filter((f): f is string => f !== null);
  const clue3 = clue3Facts.length > 0 ? clue3Facts.join('. ') : "That's all the data we've got — good luck!";

  return [clue1, clue2, clue3];
}

const LEADING_ARTICLES = /^(the|a|an)\s+/;

// Lowercases, drops apostrophes entirely (so "Captain's" -> "captains", one
// word rather than two), replaces remaining punctuation with spaces,
// collapses whitespace, and drops a leading article.
function cleanWords(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLES, '');
}

// Lowercases, drops a colon/parenthetical subtitle (so "Terraforming Mars:
// Ares Expedition" and "Terraforming Mars" normalize the same — a deliberate
// forgiveness call, see isCorrectGuess), strips punctuation, and drops a
// leading article.
export function normalizeGuess(text: string): string {
  return cleanWords(text.split(/[:(]/)[0]);
}

// Splits a title into its normalized base and (optional) subtitle, e.g.
// "Star Trek: Captain's Chair" -> { base: "star trek", subtitle: "captains chair" }.
function splitTitle(title: string): { base: string; subtitle: string } {
  const [rawBase, ...rest] = title.split(/[:(]/);
  const rawSubtitle = rest.join(' ').replace(/\)/g, '');
  return { base: cleanWords(rawBase), subtitle: cleanWords(rawSubtitle) };
}

// Alphabetizes a normalized string's words so word order stops mattering —
// "captains chair star trek" and "star trek captains chair" both collapse
// to the same canonical form. Doesn't touch spelling, so it composes with
// the fuzzy edit-distance check below rather than replacing it.
function sortedWords(normalized: string): string {
  return normalized.split(' ').filter(Boolean).sort().join(' ');
}

// Exact match, or a typo-tolerant fuzzy match bounded to ~15% of the
// target's length (min 1, max 6 edits) — forgiving of small typos without
// accepting a genuinely different title.
function fuzzyMatches(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const maxDist = Math.min(6, Math.max(1, Math.floor(b.length * 0.15)));
  return editDistanceAtMost(a, b, maxDist);
}

function candidateMatches(normGuess: string, candidate: string): boolean {
  return fuzzyMatches(normGuess, candidate) || fuzzyMatches(sortedWords(normGuess), sortedWords(candidate));
}

export type GuessMatchTier = 'full' | 'subtitle' | 'base' | 'none';

// Classifies a guess against the title's base, subtitle, and full (base +
// subtitle) forms — so a guess can include or omit the subtitle — trying
// both each candidate's natural word order and a word-order-independent
// form, so "captains chair star trek" matches "Star Trek: Captain's Chair"
// as readily as "star trek captains chair" does. See cleanWords/fuzzyMatches
// for the punctuation/typo forgiveness layered underneath.
//
// The tier matters beyond pass/fail: a 'base'-only match (the subtitle was
// never mentioned) is the one case that can be genuinely ambiguous — see
// findDisambiguationCandidates below and messageCreate.ts's use of this.
export function classifyGuessMatch(guess: string, title: string): GuessMatchTier {
  const normGuess = cleanWords(guess);
  if (!normGuess) return 'none';

  const { base, subtitle } = splitTitle(title);
  const full = subtitle ? `${base} ${subtitle}` : base;

  if (candidateMatches(normGuess, full)) return 'full';
  if (subtitle && candidateMatches(normGuess, subtitle)) return 'subtitle';
  if (candidateMatches(normGuess, base)) return 'base';
  return 'none';
}

export function isCorrectGuess(guess: string, title: string): boolean {
  return classifyGuessMatch(guess, title) !== 'none';
}

// Words too common in titles or guesses to signal a near miss on their own
// ("Game of Thrones" shouldn't be "close" to every "... of ..." title).
const NEAR_MISS_IGNORED_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'its', 'this', 'that', 'not',
  'game', 'games', 'board', 'card', 'cards', 'edition',
]);

// A title's or guess's words that can count toward a near miss: 3+ letters,
// not a bare number ("2" alone says nothing), not a filler word.
function significantWords(text: string): string[] {
  return cleanWords(text)
    .split(' ')
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !NEAR_MISS_IGNORED_WORDS.has(w));
}

// One typo is forgiven on longer words ("wonder" ~ "wonders"); short words
// must match exactly, since one edit turns "ride" into "rise".
function wordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= 5 && b.length >= 5 && editDistanceAtMost(a, b, 1);
}

// A wrong guess that still shares a meaningful word with the title, e.g.
// "Pandemic" for "Pandemic Legacy: Season 2", or "Pandemic Legacy Season 1".
// Only meaningful once classifyGuessMatch has said 'none' — callers check
// that first, so a correct guess never comes back as merely "close".
export function isNearMissGuess(guess: string, title: string): boolean {
  const titleWords = significantWords(title); // subtitle words count too
  return significantWords(guess).some((g) => titleWords.some((t) => wordsMatch(g, t)));
}

// Other catalog entries whose own base title (see splitTitle) is a match for
// the guess itself — i.e. other games this guess could equally have meant.
// Only meaningful for a 'base'-tier guess (see classifyGuessMatch): a guess
// that already named the subtitle has already disambiguated itself. Returns
// an empty/single-element array when the guess isn't actually ambiguous (no
// catalog loaded, or the current answer is the only game with that base) —
// callers should only treat 2+ results as needing a clarification prompt.
// Only ranked, non-expansion entries are offered. An unranked entry's
// is_expansion flag can't be trusted — BGG's dump lists brand-new or unrated
// expansions/promos (e.g. a freshly announced scenario pack) as is_expansion=0
// with no rank, and live-search discoveries carry a placeholder
// isExpansion=false — so letting them through put expansions and promos in the
// "which did you mean?" dropdown. The weekly answer is always a ranked base
// game (see getTopRankedGames), so nothing legitimate is lost.
// Deliberately guarantees the real answer's entry is included whenever the
// catalog knows about it at all, even on the off chance the base-text search
// itself somehow missed it, so the correct option is always one of the
// choices offered.
export function findDisambiguationCandidates(guess: string, correctBggId: string, limit = 25): BGGCatalogEntry[] {
  if (!isCatalogLoaded()) return [];

  const guessBase = splitTitle(guess).base;
  if (!guessBase) return [];

  const results = searchCatalog(guessBase, 50, { skipExact: true }).filter((e) => !e.isExpansion && e.rank !== null);
  const matches = results.filter((e) => {
    const { base } = splitTitle(e.name);
    return candidateMatches(base, guessBase) || candidateMatches(sortedWords(base), sortedWords(guessBase));
  });

  const answerEntry = getCatalogEntryById(correctBggId);
  const withAnswer = answerEntry && !matches.some((e) => e.id === correctBggId) ? [...matches, answerEntry] : matches;

  const deduped = [...new Map(withAnswer.map((e) => [e.id, e] as const)).values()];
  deduped.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  return deduped.slice(0, limit);
}

export type GuessVerdict = 'correct' | 'ambiguous' | 'close' | 'wrong';

export type GuessJudgement =
  | { verdict: 'correct' }
  // Several catalog games share the guessed base title — see findDisambiguationCandidates.
  | { verdict: 'ambiguous'; candidates: BGGCatalogEntry[] }
  // Wrong, but shares a meaningful word with the title — see isNearMissGuess.
  | { verdict: 'close' }
  | { verdict: 'wrong' };

// The one place a challenge guess is judged, shared by the Discord challenge
// (events/messageCreate.ts) and the Facebook one (social/facebookChallenge.ts)
// so both platforms always accept and reject exactly the same guesses. Only
// how each platform *responds* to a verdict differs.
export function judgeChallengeGuess(
  guess: string,
  challenge: { title: string; bggId: string },
): GuessJudgement {
  const tier = classifyGuessMatch(guess, challenge.title);
  if (tier === 'none') return { verdict: isNearMissGuess(guess, challenge.title) ? 'close' : 'wrong' };
  // A base-only guess ("Star Wars") that several catalog games share isn't
  // accepted on the spot — the guesser has to say which one they meant.
  if (tier === 'base') {
    const candidates = findDisambiguationCandidates(guess, challenge.bggId);
    if (candidates.length > 1) return { verdict: 'ambiguous', candidates };
  }
  return { verdict: 'correct' };
}

// Shared by /challenge leaderboard (commands/boardgamechallenge.ts) and the
// auto-posted-and-pinned copy in postReveal below, so the two never drift.
export function buildLeaderboardEmbed(entries: LeaderboardEntry[]): EmbedBuilder {
  const lines =
    entries.length > 0
      ? entries
          .slice(0, 10)
          .map((e, i) => `**${i + 1}.** <@${e.userId}> — ${e.points} pt${e.points === 1 ? '' : 's'}`)
      : ['No points on the board yet — guess correctly in the board game challenge to get started!'];

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🏆 Board Game Challenge — Leaderboard')
    .setDescription(lines.join('\n'));
}

async function getTextChannel(client: Client, channelId: string): Promise<TextChannel | undefined> {
  try {
    const channel = await client.channels.fetch(channelId);
    return channel?.isTextBased() && 'send' in channel ? (channel as TextChannel) : undefined;
  } catch {
    return undefined;
  }
}

// Side effect: posts one hint embed and records it. Isolated from the
// schedule-decision logic in checkAndAdvanceChallengeSchedule so posting can
// be tested/replaced independently (per CLAUDE.md 1c).
export async function postHint(
  client: Client,
  challenge: WeeklyChallenge,
  hintIndex: 1 | 2 | 3,
): Promise<void> {
  const channel = await getTextChannel(client, challenge.channelId);
  if (!channel) {
    console.warn(
      `[BoardGameChallenge] Channel ${challenge.channelId} unavailable for guild ${challenge.guildId} — skipping hint ${hintIndex}`,
    );
    return;
  }

  const pointsByStage = { 1: 100, 2: 80, 3: 50 } as const;
  // Cumulative — hint 2 also shows hint 1, hint 3 shows hints 1 and 2, so
  // nobody has to scroll back to find an earlier one (same "Hint N:" labeled
  // format /challenge status already uses).
  const cumulativeHints = challenge.clues
    .slice(0, hintIndex)
    .map((clue, i) => `**Hint ${i + 1}:** ${clue}`)
    .join('\n\n');
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`🎲 Board Game Challenge — Hint ${hintIndex}/3`)
    .setDescription(cumulativeHints)
    .setFooter({
      text: `Reply in this channel with your guess! Correct right now = ${pointsByStage[hintIndex]} points. Answer revealed at the end of this cycle — see /challenge status for the exact time.`,
    })
    .setImage('attachment://powered_by_BGG_01_SM.png');

  // Full rules only on hint 1 — the weekly "first thing posted" moment new
  // members are most likely to see, without repeating the same block on hints 2/3.
  if (hintIndex === 1) {
    embed.addFields({
      name: 'How to play',
      value:
        'Reply right here in this channel with your guess for the mystery game — no command needed. ' +
        'Wrong guesses get a ❌ reaction so you know to try again. A correct guess is deleted immediately ' +
        "and confirmed privately by DM (with your point total), so the answer stays secret for everyone " +
        "else until the reveal. Guessing earlier (fewer hints) is worth more points, and everyone " +
        'who guesses right scores, not just the first person.',
    });
  }

  const message = await channel.send({ embeds: [embed], files: [buildBggAttachment()] });
  await recordHintPosted(challenge.guildId, challenge.id, hintIndex, message.id);
}

// Side effect: posts the reveal embed (title, thumbnail, BGG link, this
// round's correct guessers) and marks the challenge revealed.
export async function postReveal(client: Client, challenge: WeeklyChallenge): Promise<void> {
  const channel = await getTextChannel(client, challenge.channelId);
  if (!channel) {
    console.warn(
      `[BoardGameChallenge] Channel ${challenge.channelId} unavailable for guild ${challenge.guildId} — skipping reveal`,
    );
    await revealChallenge(challenge.guildId, challenge.id);
    return;
  }

  const winnerLines =
    challenge.correctGuesses.length > 0
      ? challenge.correctGuesses
          .sort((a, b) => b.points - a.points)
          .map((g) => `<@${g.userId}> — ${g.points} pts`)
          .join('\n')
      : 'Nobody guessed it this week!';

  const embed = new EmbedBuilder()
    .setColor(0x57f287)
    .setTitle(`🎉 The answer was: ${challenge.title}`)
    .setURL(challenge.bggLink)
    .setDescription(`This week's game — full details on [BoardGameGeek](${challenge.bggLink}).`)
    .addFields({ name: 'Correct guessers', value: winnerLines })
    .setImage('attachment://powered_by_BGG_01_SM.png');
  if (challenge.thumbnail) embed.setThumbnail(challenge.thumbnail);

  const message = await channel.send({ embeds: [embed], files: [buildBggAttachment()] });
  await revealChallenge(challenge.guildId, challenge.id, message.id);
  await updateChallengeLeaderboardPin(client, challenge.guildId);
}

// Best-effort: when a guild has opted into challengeCleanupOldPosts (see
// /admin challenge config), deletes the immediately preceding cycle's hint +
// reveal messages right as a new cycle starts, so the channel doesn't
// accumulate every past cycle's posts for communities that don't want that
// history kept. Only the single most recently revealed challenge is cleaned
// up (not every past one) — if a delete fails partway (message already gone,
// lost Manage Messages), it's logged per-message and skipped rather than
// blocking the new cycle from starting.
async function cleanupPreviousChallengePosts(client: Client, guildId: string): Promise<void> {
  const previous = (await getChallengesForGuild(guildId))
    .filter((c) => c.revealed)
    .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))[0];
  if (!previous) return;

  const channel = await getTextChannel(client, previous.channelId);
  if (!channel) return;

  const messageIds = previous.revealMessageId
    ? [...previous.hintMessageIds, previous.revealMessageId]
    : previous.hintMessageIds;
  for (const messageId of messageIds) {
    await channel.messages.delete(messageId).catch((err) =>
      console.warn(`[BoardGameChallenge] Failed to delete old post ${messageId} for guild ${guildId}:`, err),
    );
  }
}

// Keeps a single pinned "current standings" leaderboard message live in the
// challenge channel — edited in place every time it changes (a correct
// guess, via messageCreate.ts, or the reveal above) rather than reposted, so
// it never goes stale between reveals and doesn't spam a fresh pin each
// time. Falls back to posting a new message and pinning it (unpinning any
// of the bot's own other pins first) when there's no message id on record
// yet, or the previously-pinned message has since been deleted — mirrors
// updateGeneralHubPin's edit-or-repost pattern in generalHub.ts. Best-effort:
// a missing Pin Messages permission (or any other failure) is logged and
// swallowed rather than blocking whatever triggered this (a guess being
// scored, or the reveal, both of which have already happened by this point).
export async function updateChallengeLeaderboardPin(client: Client, guildId: string): Promise<void> {
  try {
    const config = await getGuildConfig(guildId);
    if (!config.boardGameChallengeChannelId) return;

    const channel = await getTextChannel(client, config.boardGameChallengeChannelId);
    if (!channel) return;

    const entries = await getLeaderboard(guildId);
    const payload = { embeds: [buildLeaderboardEmbed(entries)] };

    if (config.challengeLeaderboardPinMessageId) {
      try {
        const existing = await channel.messages.fetch(config.challengeLeaderboardPinMessageId);
        const edited = await existing.edit(payload);
        if (!edited.pinned) await pinWithRetry(edited, `leaderboard pin for guild ${guildId}`);
        return;
      } catch {
        /* message was deleted — fall through and repost */
      }
    }

    const pins = await channel.messages.fetchPinned();
    for (const [, pinned] of pins) {
      if (pinned.author.id === client.user!.id) await pinned.unpin().catch(() => null);
    }

    const message = await channel.send(payload);
    await pinWithRetry(message, `leaderboard pin for guild ${guildId}`);
    await updateGuildConfig(guildId, { challengeLeaderboardPinMessageId: message.id });
  } catch (err) {
    console.warn(`[BoardGameChallenge] Failed to update leaderboard pin for guild ${guildId}:`, err);
  }
}

// Scores a confirmed-correct guess and runs the same public-announce/private-DM/
// leaderboard-pin sequence regardless of how the guess was confirmed — a plain
// message match (messageCreate.ts) or a disambiguation-dropdown pick
// (handleChallengeDisambiguationSelect in commands/boardgamechallenge.ts).
// Returns undefined (having done nothing further) on the race-loss path where
// recordCorrectGuess reports this user was already scored by a concurrent event.
export async function awardCorrectGuess(
  client: Client,
  guildId: string,
  challenge: WeeklyChallenge,
  userId: string,
  channel: TextChannel,
): Promise<{ points: number; totalPoints: number } | undefined> {
  // Guesses are only accepted once hint 1 has posted, so this is never 0.
  const result = await recordCorrectGuess(guildId, challenge.id, userId, challenge.hintsPostedCount as 1 | 2 | 3);
  if (!result) return undefined;

  // No visible trace of a correct guess should linger in-channel before the
  // reveal — post an answer-free acknowledgement instead.
  await channel
    .send(`🎉 <@${userId}> guessed it! (+${result.points} points)`)
    .catch((err: unknown) =>
      console.warn(`[BoardGameChallenge] Failed to post correct-guess announcement in guild ${guildId}:`, err),
    );

  try {
    const user = await client.users.fetch(userId);
    await user.send(
      `🎉 Correct! **${challenge.title}** was this cycle's board game challenge — you earned **${result.points} points** ` +
        `(guessed after hint ${challenge.hintsPostedCount}/3). Your running total is now **${result.totalPoints} points**. ` +
        "Keep it to yourself until the reveal!",
    );
  } catch (err) {
    console.warn(`[BoardGameChallenge] Failed to DM ${userId} their guess result:`, err);
  }

  await updateChallengeLeaderboardPin(client, guildId);
  return result;
}

async function startNewChallenge(
  client: Client,
  guildId: string,
  channelId: string,
  periodStart: string,
  cleanupOldPosts: boolean,
  alsoExclude: ReadonlySet<string> = new Set(),
): Promise<void> {
  const game = await selectWeeklyGame(guildId, alsoExclude);
  if (!game) {
    console.warn(`[BoardGameChallenge] No BGG catalog entries available — skipping guild ${guildId}`);
    return;
  }

  if (cleanupOldPosts) await cleanupPreviousChallengePosts(client, guildId);

  const challenge = await createWeeklyChallenge(guildId, {
    weekStart: periodStart,
    bggId: game.id,
    title: game.name,
    clues: generateClues(game),
    thumbnail: game.thumbnail,
    bggLink: game.bggLink,
    channelId,
  });
  await postHint(client, challenge, 1);
}

function daysSinceMonday(weekday: number): number {
  return (weekday + 6) % 7; // Sun(0)->6, Mon(1)->0, Tue(2)->1, ... Sat(6)->5
}

// One challenge cycle's length in calendar days, by frequency — used both to
// size the "no active challenge" -> "force-reveal a stale one" staleness
// window and (for 'biweekly') to find which 14-day bucket "now" falls into.
function periodLengthDays(frequency: GuildConfig['challengeFrequency']): number {
  if (frequency === 'daily') return 1;
  if (frequency === 'biweekly') return 14;
  return 7;
}

// A stage's configured weekday only means anything when the cycle spans a
// full week ('weekly'/'biweekly') — a 'daily' cycle has no "day of week" of
// its own, so every stage falls on the cycle's own day (offset 0) regardless
// of what's stored in *Weekday, and only the *Hour fields matter for it.
function stageDayOffset(frequency: GuildConfig['challengeFrequency'], weekday: number): number {
  return frequency === 'daily' ? 0 : daysSinceMonday(weekday);
}

// The Monday ("YYYY-MM-DD") of the current 14-day bucket for 'biweekly' mode,
// counting in exact 14-day increments from `anchor` (itself always a Monday —
// see mondayOfDateInTimeZone in /admin challenge config's start_date
// handling). Returns undefined if `anchor` is still in the future (the
// bi-weekly cycle hasn't started yet) so the caller knows not to create a
// challenge yet. Landing in the "off" week of a bucket still resolves to that
// bucket's Monday — the same one the "on" week's challenge was created
// under — so the "already started this period" check below correctly finds
// it and doesn't start a second one; a new challenge only becomes possible
// again once a full 14 days have passed.
function biweeklyPeriodStart(anchor: string, timeZone: string): string | undefined {
  const thisMonday = mondayOfWeekInTimeZone(timeZone);
  const [anchorYear, anchorMonth, anchorDay] = anchor.split('-').map(Number);
  const [nowYear, nowMonth, nowDay] = thisMonday.split('-').map(Number);
  const anchorMs = Date.UTC(anchorYear, anchorMonth - 1, anchorDay);
  const thisMondayMs = Date.UTC(nowYear, nowMonth - 1, nowDay);
  const daysSinceAnchor = Math.round((thisMondayMs - anchorMs) / (24 * 60 * 60 * 1000));
  if (daysSinceAnchor < 0) return undefined;
  const periodsElapsed = Math.floor(daysSinceAnchor / 14);
  const periodStartMs = anchorMs + periodsElapsed * 14 * 24 * 60 * 60 * 1000;
  return new Date(periodStartMs).toISOString().slice(0, 10);
}

// The date a new challenge cycle would start on right now, per `config`'s
// frequency — undefined only for 'biweekly' before its anchor date has
// arrived. 'daily' starts fresh every day; 'weekly' every Monday; 'biweekly'
// every other Monday from challengeCycleAnchor (defaulting to "starting this
// week" if no anchor has been set yet — see handleChallengeConfig).
function currentPeriodStart(config: GuildConfig): string | undefined {
  if (config.challengeFrequency === 'daily') {
    const { year, month, day } = todayInTimeZone(config.timezone);
    return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  }
  if (config.challengeFrequency === 'biweekly') {
    return config.challengeCycleAnchor
      ? biweeklyPeriodStart(config.challengeCycleAnchor, config.timezone)
      : mondayOfWeekInTimeZone(config.timezone);
  }
  return mondayOfWeekInTimeZone(config.timezone);
}

// The absolute instant (UTC) that `weekday`/`hour` falls on within the cycle
// that starts on `periodStart` ("YYYY-MM-DD", as read on a clock in
// `timeZone`) — `weekday` is pre-resolved to a day offset via
// stageDayOffset so this works the same regardless of frequency. Comparing
// real instants — rather than "is today's weekday exactly X" — is what lets
// a stage catch up after an outage that spans past its scheduled day
// entirely (e.g. the bot is down all of Wednesday and comes back Friday): a
// same-day-only comparison would never match again once Wednesday has
// passed, permanently skipping that hint and every stage after it that
// depends on it, even though the challenge itself isn't stale enough yet to
// hit the force-reveal safety net below.
function stageInstant(periodStart: string, dayOffset: number, hour: number, timeZone: string): number {
  const [year, month, day] = periodStart.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1, day));
  target.setUTCDate(target.getUTCDate() + dayOffset);
  return zonedTimeToUtc(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), hour, 0, timeZone).getTime();
}

// How long after hint 1's scheduled moment the scheduler will still start a
// brand-new cycle for it — comfortably longer than the hourly check's own
// cadence (so normal jitter never causes a miss) but short enough that a
// genuinely-missed moment (bot off, data reset, etc.) waits for the next
// real occurrence instead of firing late. See the "start a new challenge"
// branch below.
const START_NEW_CHALLENGE_GRACE_MS = 90 * 60 * 1000;

// The minimal progress a challenge record needs for scheduling — shared by
// the Discord challenge (WeeklyChallenge) and the Facebook one
// (FacebookChallenge in facebookChallengeStorage.ts), which run on the same
// schedule with their own records.
export interface ChallengeProgress {
  weekStart: string;
  hintsPostedCount: 0 | 1 | 2 | 3;
}

export type ChallengeStep =
  | { kind: 'idle' }
  | { kind: 'force-reveal' }
  | { kind: 'start'; periodStart: string }
  | { kind: 'hint'; index: 1 | 2 | 3 }
  | { kind: 'reveal' };

// "What's due right now?" decision for one challenge track, given the guild's
// schedule config, its active (unrevealed) challenge if any, the weekStarts of
// every challenge already created on that track, and the current instant.
// No side effects — but `now` must really be now: which period is current is
// read from the wall clock (see currentPeriodStart), so tests fake the clock
// rather than passing an arbitrary `now`. Every decision is guarded by state stored on the
// challenge record rather than a separate "did we already fire" timestamp, so
// it's idempotent across ticks and catches up after a missed tick/restart
// (see checkBggCatalogReminder for the precedent this follows). Callers own
// the side effects for each step — see checkAndAdvanceChallengeSchedule below
// (Discord) and src/social/facebookChallenge.ts (Facebook).
export function decideChallengeStep(
  config: GuildConfig,
  active: ChallengeProgress | undefined,
  startedPeriods: ReadonlySet<string>,
  now: number,
): ChallengeStep {
  const periodMs = periodLengthDays(config.challengeFrequency) * 24 * 60 * 60 * 1000;

  // Safety net: if a challenge is still unrevealed a full cycle after it
  // started (e.g. the bot was down for an extended stretch), force the
  // reveal now instead of leaving it stuck forever and blocking every
  // future cycle's "no active challenge" creation check. `weekStart` must
  // be interpreted as midnight in the guild's *own* timezone (via
  // stageInstant, same as every other stage) — plain `new Date(weekStart)`
  // reads it as UTC midnight instead, which for a zone behind UTC (e.g.
  // America/New_York) pulls this threshold hours earlier than a true full
  // cycle, and in daily mode (a 24h period) that error is large enough to
  // fire before hint 2/3 ever got a chance to catch up.
  if (active && now - stageInstant(active.weekStart, 0, 0, config.timezone) > periodMs) {
    return { kind: 'force-reveal' };
  }

  if (!active) {
    const periodStart = currentPeriodStart(config);
    if (periodStart === undefined) return { kind: 'idle' };
    const hint1Instant = stageInstant(
      periodStart,
      stageDayOffset(config.challengeFrequency, config.challengeClue1Weekday),
      config.challengeClue1Hour,
      config.timezone,
    );
    // Starting a brand-new cycle deliberately does NOT catch up like the
    // stages below do — only fires within a short window of hint 1's
    // actual moment (long enough to absorb the hourly check's own timing
    // jitter, per the "Note on timing precision" in TESTING.md 4.9), not
    // "any time after it, indefinitely." Once a cycle is already running,
    // losing it to an outage is worse than posting late, so hint 2/3/
    // reveal/hint-1-retry below still catch up no matter how overdue —
    // but deciding whether to START one is different: if the moment's
    // already passed (the bot was off, config/data just got reset, etc.),
    // members reasonably expect it to wait for the next real occurrence,
    // not suddenly post right now at an unexpected time.
    if (now < hint1Instant || now - hint1Instant > START_NEW_CHALLENGE_GRACE_MS) return { kind: 'idle' };
    // Guards against restarting the cycle later in the same period
    // when the reveal is scheduled on/after hint 1's moment (e.g. a
    // same-day testing schedule, or 'daily' mode where they're always
    // the same day): right after a reveal, `active` is briefly
    // undefined again, and hint 1's moment has already passed for the
    // rest of the period, so the plain "!active" check above would
    // otherwise fire again on the next tick and start a second
    // challenge. Checking for an existing challenge this period
    // (revealed or not) prevents that.
    if (startedPeriods.has(periodStart)) return { kind: 'idle' };
    return { kind: 'start', periodStart };
  }

  const stageDue = (weekday: number, hour: number): boolean =>
    now >= stageInstant(active.weekStart, stageDayOffset(config.challengeFrequency, weekday), hour, config.timezone);

  // hintsPostedCount 0 here means the challenge was created but hint 1 never
  // actually posted (e.g. its destination was unavailable at that moment) —
  // retry it rather than leaving the challenge stuck forever.
  if (active.hintsPostedCount === 0 && stageDue(config.challengeClue1Weekday, config.challengeClue1Hour)) {
    return { kind: 'hint', index: 1 };
  }
  if (active.hintsPostedCount === 1 && stageDue(config.challengeClue2Weekday, config.challengeClue2Hour)) {
    return { kind: 'hint', index: 2 };
  }
  if (active.hintsPostedCount === 2 && stageDue(config.challengeClue3Weekday, config.challengeClue3Hour)) {
    return { kind: 'hint', index: 3 };
  }
  if (stageDue(config.challengeRevealWeekday, config.challengeRevealHour)) return { kind: 'reveal' };
  return { kind: 'idle' };
}

// When a stage of `weekStart`'s cycle is scheduled — shown to players so they
// know when the next hint unlocks and how long they have to guess (e.g. on
// the Facebook challenge cards).
export function challengeStageInstant(
  config: GuildConfig,
  weekStart: string,
  stage: 1 | 2 | 3 | 'reveal',
): Date {
  const [weekday, hour] =
    stage === 1
      ? [config.challengeClue1Weekday, config.challengeClue1Hour]
      : stage === 2
        ? [config.challengeClue2Weekday, config.challengeClue2Hour]
        : stage === 3
          ? [config.challengeClue3Weekday, config.challengeClue3Hour]
          : [config.challengeRevealWeekday, config.challengeRevealHour];
  return new Date(stageInstant(weekStart, stageDayOffset(config.challengeFrequency, weekday), hour, config.timezone));
}

export function revealInstantFor(config: GuildConfig, weekStart: string): Date {
  return challengeStageInstant(config, weekStart, 'reveal');
}

// Polled from the existing hourly ready.ts loop — see decideChallengeStep for
// the scheduling rules; this applies them to the Discord challenge.
export async function checkAndAdvanceChallengeSchedule(client: Client): Promise<void> {
  const guildIds = await getGuildIdsWithConfig();
  const now = Date.now();

  for (const guildId of guildIds) {
    const config = await getGuildConfig(guildId);
    if (!config.boardGameChallengeEnabled || !config.boardGameChallengeChannelId) continue;

    const channelId = config.boardGameChallengeChannelId;
    const active = await getActiveChallenge(guildId);
    const startedPeriods = new Set((await getChallengesForGuild(guildId)).map((c) => c.weekStart));
    const step = decideChallengeStep(config, active, startedPeriods, now);

    if (step.kind === 'force-reveal') {
      await postReveal(client, active!).catch((err) =>
        console.error(`[BoardGameChallenge] Catch-up reveal failed for guild ${guildId}:`, err),
      );
      continue;
    }

    try {
      if (step.kind === 'start') {
        // Never pick the game the Facebook challenge is currently running.
        // (When both start in the same tick, Discord picks first and the
        // Facebook pick excludes Discord's — see facebookChallenge.ts.)
        const facebookActive = config.facebookChallengeEnabled ? await getActiveFacebookChallenge(guildId) : undefined;
        await startNewChallenge(
          client,
          guildId,
          channelId,
          step.periodStart,
          config.challengeCleanupOldPosts,
          new Set(facebookActive ? [facebookActive.bggId] : []),
        );
      } else if (step.kind === 'hint' && step.index === 1) {
        // Hint 1 was recorded as started but never actually posted — most
        // likely the channel it was created against was unavailable at that
        // moment (e.g. deleted right after, or a stale config value). If the
        // admin has since pointed the config at a different channel,
        // re-point this still-unstarted challenge there too — nothing has
        // posted yet, so there's no prior channel to stay consistent with.
        const target = active!.channelId === channelId
          ? active!
          : (await updateChallengeChannel(guildId, active!.id, channelId)) ?? active!;
        await postHint(client, target, 1);
      } else if (step.kind === 'hint') {
        await postHint(client, active!, step.index);
      } else if (step.kind === 'reveal') {
        await postReveal(client, active!);
      }
    } catch (err) {
      console.error(`[BoardGameChallenge] Schedule check failed for guild ${guildId}:`, err);
    }
  }
}

export { getLeaderboard };
