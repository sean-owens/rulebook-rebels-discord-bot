// Game-night-level flyer logic: maps a GameNight + the guild's flyer settings
// onto renderFlyer's input, and stores each guild's uploaded logo. Flyers
// themselves are never stored — they're re-rendered from the event's current
// details whenever needed (event creation, edits, /admin flyer preview).
import { AttachmentBuilder } from 'discord.js';
import { GameNight } from '../utils/storage';
import { GuildConfig } from '../utils/config';
import { readBinary, writeBinary, deleteBinary } from '../utils/db';
import { stripDiscordMarkup } from '../social/facebookPublisher';
import { DEFAULT_FLYER_THEME, FlyerContent, FlyerLogo, FlyerTheme, renderFlyer } from './renderFlyer';

export const FLYER_FILENAME = 'event-flyer.png';
export const MAX_LOGO_BYTES = 4 * 1024 * 1024;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

export function flyerThemeFor(
  config: Pick<GuildConfig, 'flyerBackgroundColor' | 'flyerAccentColor' | 'flyerTextColor'>,
): FlyerTheme {
  return {
    background: config.flyerBackgroundColor || DEFAULT_FLYER_THEME.background,
    accent: config.flyerAccentColor || DEFAULT_FLYER_THEME.accent,
    text: config.flyerTextColor || DEFAULT_FLYER_THEME.text,
  };
}

// Sniffs the actual file bytes rather than trusting a filename/content type —
// only PNG and JPEG are embedded reliably by the renderer.
export function detectLogoMimeType(data: Buffer): FlyerLogo['mimeType'] | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  return null;
}

export function ordinalDay(day: number): string {
  const lastTwo = day % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${day}th`;
  return `${day}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th'}`;
}

export function facebookPageUrl(pageId: string): string {
  return `https://www.facebook.com/${pageId}`;
}

// The event fields printed on the flyer. If any of these change, the flyer
// image changes — which on Facebook means replacing the post (a photo's image
// can't be swapped in place).
export function flyerFieldsChanged(
  before: Pick<GameNight, 'title' | 'startTimeISO' | 'endTimeISO' | 'location' | 'description'>,
  after: Pick<GameNight, 'title' | 'startTimeISO' | 'endTimeISO' | 'location' | 'description'>,
): boolean {
  return (
    (before.title ?? '') !== (after.title ?? '') ||
    before.startTimeISO !== after.startTimeISO ||
    before.endTimeISO !== after.endTimeISO ||
    before.location !== after.location ||
    before.description !== after.description
  );
}

// Longest presenter name the "<name> presents" line can show without being cut
// off (see GROUP_NAME_MAX_CHARS in renderFlyer.ts) — enforced when it's set.
export const MAX_PRESENTER_NAME_CHARS = 32;

// The configured presenter name, falling back to the Discord server's name.
export function presenterNameFor(config: Pick<GuildConfig, 'flyerPresenterName'>, guildName: string): string {
  return config.flyerPresenterName?.trim() || guildName;
}

export function buildEventFlyerContent(
  gn: GameNight,
  config: Pick<
    GuildConfig,
    | 'timezone'
    | 'discordInviteUrl'
    | 'facebookPageId'
    | 'flyerPresenterName'
    | 'flyerBackgroundColor'
    | 'flyerAccentColor'
    | 'flyerTextColor'
  >,
  guildName: string,
  logo: FlyerLogo | null,
): FlyerContent {
  const start = new Date(gn.startTimeISO);
  const timeZone = config.timezone || 'UTC';
  const weekday = start.toLocaleDateString('en-US', { weekday: 'long', timeZone });
  const month = start.toLocaleDateString('en-US', { month: 'long', timeZone });
  const day = Number(start.toLocaleDateString('en-US', { day: 'numeric', timeZone }));
  return {
    groupName: presenterNameFor(config, guildName),
    title: stripDiscordMarkup(gn.title ?? 'Game Night') || 'Game Night',
    weekday,
    dateLabel: `${month} ${ordinalDay(day)}`,
    timeLabel: gn.time,
    location: stripDiscordMarkup(gn.location),
    description: stripDiscordMarkup(gn.description),
    logo,
    discordUrl: config.discordInviteUrl || undefined,
    facebookUrl: config.facebookPageId ? facebookPageUrl(config.facebookPageId) : undefined,
    theme: flyerThemeFor(config),
  };
}

// ── Logo storage ──────────────────────────────────────────────────────────────

function logoStorageKey(guildId: string): string {
  return `flyer-logos/${guildId}`;
}

// Validates and stores a guild's logo, returning the storage key to save in
// config, or an error message suitable for the admin.
export async function saveFlyerLogo(
  guildId: string,
  data: Buffer,
): Promise<{ ok: true; file: string } | { ok: false; error: string }> {
  if (data.length > MAX_LOGO_BYTES) {
    return { ok: false, error: 'That image is over 4 MB — please upload a smaller one.' };
  }
  const mimeType = detectLogoMimeType(data);
  if (!mimeType) return { ok: false, error: 'The logo must be a PNG or JPEG image (a PNG with a transparent background looks best).' };
  const file = logoStorageKey(guildId);
  await writeBinary(file, data, mimeType);
  return { ok: true, file };
}

export async function removeFlyerLogo(file: string): Promise<void> {
  await deleteBinary(file);
}

export async function loadFlyerLogo(config: Pick<GuildConfig, 'flyerLogoFile'>): Promise<FlyerLogo | null> {
  if (!config.flyerLogoFile) return null;
  const data = await readBinary(config.flyerLogoFile);
  if (!data) {
    console.warn(`Flyer logo ${config.flyerLogoFile} is configured but missing from storage — rendering without it.`);
    return null;
  }
  const mimeType = detectLogoMimeType(data);
  return mimeType ? { data, mimeType } : null;
}

// ── Generation ────────────────────────────────────────────────────────────────

// Renders the flyer for an event if the guild has flyers turned on. Never
// throws: a rendering problem must not block creating or editing the event —
// it's logged and the event simply goes out without a flyer.
export async function generateEventFlyer(
  gn: GameNight,
  config: GuildConfig,
  guildName: string,
): Promise<Buffer | null> {
  if (!config.flyerEnabled) return null;
  try {
    const logo = await loadFlyerLogo(config);
    return await renderFlyer(buildEventFlyerContent(gn, config, guildName, logo));
  } catch (err) {
    console.warn(`Could not render flyer for game night ${gn.id}:`, err);
    return null;
  }
}

export function flyerAttachment(flyer: Buffer): AttachmentBuilder {
  return new AttachmentBuilder(flyer, { name: FLYER_FILENAME });
}
