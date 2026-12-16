import { ActionRowBuilder, Message, StringSelectMenuBuilder, TextChannel } from 'discord.js';
import { getGuildConfig } from '../utils/config';
import { getActiveChallenge, WeeklyChallenge } from '../utils/boardGameChallengeStorage';
import { judgeChallengeGuess, awardCorrectGuess } from '../utils/boardGameChallenge';
import type { BGGCatalogEntry } from '../utils/bggCatalog';

export const CHALLENGE_DISAMBIG_PREFIX = 'bgchallenge_disambig_';

export function closeGuessAnnouncement(userId: string): string {
  return `🔥 <@${userId}> is getting close — part of that guess was right! (Guess removed so nobody else gets a head start.)`;
}

// Side effect: a close guess ("Pandemic" for "Pandemic Legacy: Season 2")
// gives away part of the answer, so — like a correct one — it's deleted, and
// an answer-free note tells the guesser they're on the right track. Discord's
// version of the Facebook challenge hiding a close comment. If the guess
// can't be deleted, nothing is posted, since a "close!" next to a visible
// guess would tip off everyone in the channel.
async function handleCloseGuess(message: Message): Promise<void> {
  try {
    await message.delete();
  } catch (err) {
    console.warn(
      `[BoardGameChallenge] Could not delete close guess in guild ${message.guildId} (missing Manage Messages?) — not announcing it:`,
      err,
    );
    return;
  }
  await (message.channel as TextChannel)
    .send(closeGuessAnnouncement(message.author.id))
    .catch((err: unknown) =>
      console.warn(`[BoardGameChallenge] Failed to post close-guess note in guild ${message.guildId}:`, err),
    );
}

// Side effect: asks the guesser which of several same-base games they meant.
// The customId carries the challenge and guesser ids (no underscores in
// either) so the select handler can reject anyone else's click.
async function sendDisambiguationPrompt(
  message: Message,
  challenge: WeeklyChallenge,
  candidates: BGGCatalogEntry[],
): Promise<void> {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`${CHALLENGE_DISAMBIG_PREFIX}${challenge.id}_${message.author.id}`)
    .setPlaceholder('Which game did you mean?')
    .addOptions(
      candidates.map((c) => ({
        label: (c.year ? `${c.name} (${c.year})` : c.name).slice(0, 100),
        value: c.id,
      })),
    );

  await message
    .reply({
      content: '🤔 That could match more than one game — pick the one you meant:',
      components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select)],
    })
    .catch((err: unknown) =>
      console.warn(`[BoardGameChallenge] Failed to send disambiguation prompt in guild ${challenge.guildId}:`, err),
    );
}

// Guesses for the weekly board game challenge (see boardGameChallenge.ts)
// arrive as plain messages in the guild's configured channel rather than a
// slash command, since that's the natural way to "reply with your guess" —
// this is the bot's only feature that reads message content.
export async function handleMessageCreate(message: Message): Promise<void> {
  if (message.author.bot || !message.guildId) return;

  const config = await getGuildConfig(message.guildId);
  if (!config.boardGameChallengeChannelId || message.channelId !== config.boardGameChallengeChannelId) return;

  const challenge = await getActiveChallenge(message.guildId);
  if (!challenge || challenge.hintsPostedCount === 0) return;
  if (challenge.correctGuesses.some((g) => g.userId === message.author.id)) return;

  // Same verdict the Facebook challenge uses (see judgeChallengeGuess).
  const judgement = judgeChallengeGuess(message.content, challenge);
  if (judgement.verdict === 'wrong') {
    await message.react('❌').catch(() => null);
    return;
  }
  if (judgement.verdict === 'close') {
    await handleCloseGuess(message);
    return;
  }
  if (judgement.verdict === 'ambiguous') {
    await sendDisambiguationPrompt(message, challenge, judgement.candidates);
    return;
  }

  const result = await awardCorrectGuess(
    message.client,
    message.guildId,
    challenge,
    message.author.id,
    message.channel as TextChannel,
  );
  if (!result) return; // already scored (race with another event) — nothing left to do

  // Delete the guess so the answer never sits visible in-channel for others
  // to copy before the reveal.
  await message.delete().catch((err) =>
    console.warn(`[BoardGameChallenge] Failed to delete correct guess in guild ${message.guildId}:`, err),
  );
}
