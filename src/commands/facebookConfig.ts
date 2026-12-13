import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { getGuildConfig, updateGuildConfig, GuildConfig } from '../utils/config';
import { facebookTokenEnvVar, getFacebookPageToken } from '../social/facebookPublisher';
import { fetchPageName, FacebookApiError } from '../social/facebookClient';

// Typed into Discord to clear a setting, since slash command string options
// can't be submitted empty.
const CLEAR_KEYWORD = 'none';

// Facebook Page IDs are long numeric strings (the vanity username in a Page's
// URL is not accepted by the Graph API endpoints this bot uses).
const PAGE_ID_PATTERN = /^\d{5,25}$/;

export function isValidInviteUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatFacebookConfig(
  c: Pick<GuildConfig, 'facebookPageId' | 'facebookPostByDefault' | 'discordInviteUrl'>,
  env: NodeJS.ProcessEnv = process.env,
): string {
  let pageLine = '*not connected*';
  if (c.facebookPageId) {
    const envVar = facebookTokenEnvVar(c.facebookPageId);
    pageLine = getFacebookPageToken(c.facebookPageId, env)
      ? `${c.facebookPageId} — ✅ access token found (\`${envVar}\`)`
      : `${c.facebookPageId} — ⚠️ no access token yet. Set the \`${envVar}\` env var on the bot's host, then run \`/admin facebook test\``;
  }
  return [
    '**Facebook posting:**',
    `> Page: ${pageLine}`,
    `> Post new events by default: ${c.facebookPostByDefault ? 'Yes' : 'No'} *(hosts can override per event with \`facebook:\`)*`,
    `> Discord invite in posts: ${c.discordInviteUrl || "*not set — posts won't include a link to join*"}`,
  ].join('\n');
}

// /admin facebook config [page_id] [post_by_default] [discord_invite] — shows the
// server's Facebook settings, or changes them.
export async function handleFacebookConfig(interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId!;
  const rawPageId = interaction.options.getString('page_id');
  const postByDefault = interaction.options.getBoolean('post_by_default');
  const rawInvite = interaction.options.getString('discord_invite');

  const patch: Partial<GuildConfig> = {};

  if (rawPageId !== null) {
    const pageId = rawPageId.trim();
    if (pageId.toLowerCase() === CLEAR_KEYWORD) {
      patch.facebookPageId = '';
    } else if (!PAGE_ID_PATTERN.test(pageId)) {
      await interaction.reply({
        content: `"${pageId}" doesn't look like a Facebook Page ID — it should be a long number (find it on your Page under About → Page transparency). Use \`${CLEAR_KEYWORD}\` to disconnect.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else {
      patch.facebookPageId = pageId;
    }
  }

  if (rawInvite !== null) {
    const invite = rawInvite.trim();
    if (invite.toLowerCase() === CLEAR_KEYWORD) {
      patch.discordInviteUrl = '';
    } else if (!isValidInviteUrl(invite)) {
      await interaction.reply({
        content: `"${invite}" isn't a valid https link. Use a Discord invite like \`https://discord.gg/abc123\` (ideally one that never expires), or \`${CLEAR_KEYWORD}\` to remove it.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else {
      patch.discordInviteUrl = invite;
    }
  }

  if (postByDefault !== null) patch.facebookPostByDefault = postByDefault;

  if (Object.keys(patch).length === 0) {
    await interaction.reply({
      content: formatFacebookConfig(await getGuildConfig(guildId)),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const updated = await updateGuildConfig(guildId, patch);
  await interaction.reply({
    content: formatFacebookConfig(updated).replace('**Facebook posting:**', '**Facebook posting updated:**'),
    flags: MessageFlags.Ephemeral,
  });
}

// /admin facebook test — read-only check that the configured Page and its token
// actually work, so admins find a bad token now rather than on the next event.
export async function handleFacebookTest(interaction: ChatInputCommandInteraction): Promise<void> {
  const config = await getGuildConfig(interaction.guildId!);
  if (!config.facebookPageId) {
    await interaction.reply({
      content: 'Facebook isn\'t connected yet — set a Page with `/admin facebook config page_id:<id>` first.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const token = getFacebookPageToken(config.facebookPageId);
  if (!token) {
    await interaction.reply({
      content: `No access token found for Page ${config.facebookPageId}. Set the \`${facebookTokenEnvVar(config.facebookPageId)}\` env var on the bot's host, then try again.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const name = await fetchPageName(config.facebookPageId, token);
    await interaction.editReply(
      `✅ Connected to the Facebook Page **${name}**. Nothing was posted — this checks the token can see the Page, not that it has \`pages_manage_posts\`, so the first event post is the real test of posting.`,
    );
  } catch (err) {
    const reason = err instanceof FacebookApiError ? err.message : 'unexpected error talking to Facebook';
    await interaction.editReply(`❌ Couldn't reach the Facebook Page: ${reason}.`);
  }
}
