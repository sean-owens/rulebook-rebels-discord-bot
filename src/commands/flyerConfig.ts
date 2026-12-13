import { Attachment, ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { getGuildConfig, updateGuildConfig, GuildConfig } from '../utils/config';
import { loadGameNights, GameNight } from '../utils/storage';
import {
  buildEventFlyerContent,
  flyerAttachment,
  flyerThemeFor,
  isValidHexColor,
  loadFlyerLogo,
  MAX_LOGO_BYTES,
  MAX_PRESENTER_NAME_CHARS,
  removeFlyerLogo,
  saveFlyerLogo,
} from '../flyer/eventFlyer';
import { renderFlyer } from '../flyer/renderFlyer';
import { stripDiscordMarkup } from '../social/facebookPublisher';

// Typed into a colour option to go back to the built-in colour.
const RESET_KEYWORD = 'default';

// [command option, GuildConfig key, FlyerTheme key, label]
const COLOR_OPTIONS = [
  ['background_color', 'flyerBackgroundColor', 'background', 'Background'],
  ['accent_color', 'flyerAccentColor', 'accent', 'Headings'],
  ['text_color', 'flyerTextColor', 'text', 'Body text'],
] as const;

export function formatFlyerConfig(c: GuildConfig, guildName: string): string {
  const theme = flyerThemeFor(c);
  const presenter = c.flyerPresenterName?.trim()
    ? `"${c.flyerPresenterName} presents"`
    : `"${guildName} presents" *(server name — change with \`presenter_name\`)*`;
  return [
    '**Event flyers:**',
    `> Generate flyers for new events: ${c.flyerEnabled ? 'Yes' : 'No'}`,
    `> Logo: ${c.flyerLogoFile ? 'uploaded' : '*none — flyers show no logo*'}`,
    `> Presenter line: ${presenter}`,
    ...COLOR_OPTIONS.map(
      ([, configKey, themeKey, label]) => `> ${label} colour: ${theme[themeKey]}${c[configKey] ? '' : ' *(default)*'}`,
    ),
    `> QR codes: Discord ${c.discordInviteUrl ? '✅' : '— *set an invite with /admin facebook config*'} · Facebook ${c.facebookPageId ? '✅' : '— *connect a Page with /admin facebook config*'}`,
    'Use `/admin flyer preview` to see how flyers will look.',
  ].join('\n');
}

async function downloadAttachment(attachment: Attachment): Promise<Buffer> {
  const res = await fetch(attachment.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// /admin flyer config [enabled] [logo] [remove_logo] [presenter_name] [*_color] —
// shows the server's flyer settings, or changes them.
export async function handleFlyerConfig(interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId!;
  const guildName = interaction.guild?.name ?? '';
  const enabled = interaction.options.getBoolean('enabled');
  const logo = interaction.options.getAttachment('logo');
  const removeLogo = interaction.options.getBoolean('remove_logo') ?? false;
  const rawPresenter = interaction.options.getString('presenter_name');

  const patch: Partial<GuildConfig> = {};
  if (rawPresenter !== null) {
    const presenter = stripDiscordMarkup(rawPresenter);
    if (presenter.toLowerCase() === RESET_KEYWORD) {
      patch.flyerPresenterName = '';
    } else if (!presenter || presenter.length > MAX_PRESENTER_NAME_CHARS) {
      await interaction.reply({
        content: `The presenter name must be 1–${MAX_PRESENTER_NAME_CHARS} characters so it fits on the flyer, or \`${RESET_KEYWORD}\` to use the server name.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else {
      patch.flyerPresenterName = presenter;
    }
  }
  for (const [option, key] of COLOR_OPTIONS) {
    const raw = interaction.options.getString(option)?.trim();
    if (raw === undefined) continue;
    if (raw.toLowerCase() === RESET_KEYWORD) {
      patch[key] = '';
    } else if (isValidHexColor(raw)) {
      patch[key] = raw.toLowerCase();
    } else {
      await interaction.reply({
        content: `"${raw}" isn't a colour the flyer understands — use a hex code like \`#5b9aa6\`, or \`${RESET_KEYWORD}\`.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
  }
  if (logo && removeLogo) {
    await interaction.reply({
      content: 'Choose either `logo` (to upload a new one) or `remove_logo:true`, not both.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  if (logo && logo.size > MAX_LOGO_BYTES) {
    await interaction.reply({ content: 'That image is over 4 MB — please upload a smaller one.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (enabled !== null) patch.flyerEnabled = enabled;

  // Downloading and storing the logo can be slow — acknowledge first.
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const current = await getGuildConfig(guildId);

  if (logo) {
    let data: Buffer;
    try {
      data = await downloadAttachment(logo);
    } catch (err) {
      console.warn(`Could not download flyer logo for guild ${guildId}:`, err);
      await interaction.editReply("Couldn't download that image from Discord — try uploading it again.");
      return;
    }
    const saved = await saveFlyerLogo(guildId, data);
    if (!saved.ok) {
      await interaction.editReply(saved.error);
      return;
    }
    patch.flyerLogoFile = saved.file;
  } else if (removeLogo && current.flyerLogoFile) {
    await removeFlyerLogo(current.flyerLogoFile);
    patch.flyerLogoFile = '';
  }

  if (Object.keys(patch).length === 0) {
    await interaction.editReply(formatFlyerConfig(current, guildName));
    return;
  }
  const updated = await updateGuildConfig(guildId, patch);
  await interaction.editReply(
    formatFlyerConfig(updated, guildName).replace('**Event flyers:**', '**Event flyers updated:**'),
  );
}

// A stand-in event for previews when the server has nothing upcoming.
function sampleGameNight(config: GuildConfig, guildId: string): GameNight {
  const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  start.setUTCHours(23, 0, 0, 0);
  return {
    id: 'preview',
    title: 'Board Game Night',
    date: '',
    time: '7:00 PM – 11:00 PM',
    location: config.defaultLocation || 'Your venue here',
    link: '',
    description: config.defaultDescription || 'Bring a game or play one from our library — everyone welcome!',
    messageId: '',
    channelId: '',
    guildId,
    discordEventId: null,
    eventChannelId: null,
    startTimeISO: start.toISOString(),
    endTimeISO: null,
    rsvps: { yes: [], maybe: [], no: [] },
    createdBy: '',
    cancelled: false,
    archived: false,
    createdAt: new Date().toISOString(),
  };
}

// /admin flyer preview — renders a flyer with the current settings (even if
// flyers are switched off), using the next upcoming event or a sample one.
export async function handleFlyerPreview(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const guildId = interaction.guildId!;
  const config = await getGuildConfig(guildId);
  const upcoming = (await loadGameNights())
    .filter((g) => g.guildId === guildId && !g.cancelled && !g.archived)
    .sort((a, b) => a.startTimeISO.localeCompare(b.startTimeISO))[0];
  const gn = upcoming ?? sampleGameNight(config, guildId);

  try {
    const logo = await loadFlyerLogo(config);
    const flyer = await renderFlyer(buildEventFlyerContent(gn, config, interaction.guild?.name ?? '', logo));
    const source = upcoming ? `your next event, **${upcoming.title ?? 'Game Night'}**` : 'a sample event';
    const offNote = config.flyerEnabled ? '' : '\nFlyers are currently **off** — turn them on with `/admin flyer config enabled:true`.';
    await interaction.editReply({ content: `Preview using ${source}.${offNote}`, files: [flyerAttachment(flyer)] });
  } catch (err) {
    console.warn(`Could not render flyer preview for guild ${guildId}:`, err);
    await interaction.editReply('Something went wrong rendering the flyer — check the bot logs.');
  }
}
