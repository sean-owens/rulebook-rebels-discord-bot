import { readJson, writeJson } from './db';

const FILE = 'gamenights.json';

export interface GameNight {
  id: string;
  // Optional because events created before this field existed won't have it —
  // display code should fall back to something like "Game Night".
  title?: string;
  date: string;
  time: string;
  location: string;
  link: string;
  description: string;
  messageId: string;
  channelId: string;
  guildId: string;
  discordEventId: string | null;
  eventChannelId: string | null;
  startTimeISO: string;
  endTimeISO: string | null;
  rsvps: {
    yes: string[];
    maybe: string[];
    no: string[];
  };
  createdBy: string;
  cancelled: boolean;
  archived: boolean;
  locked?: boolean;
  lockAt?: string;
  channelDeleted?: boolean;
  createdAt: string;
  requestPinMessageId?: string;
  gameListPinMessageId?: string;
  // "Quick Actions" button hub (see src/utils/requestPin.ts's updateHubPin) —
  // Suggest a Game / Request a Game to Bring / My Games to Bring buttons,
  // posted once at event-channel creation for members who'd rather tap a
  // button than type a slash command.
  hubPinMessageId?: string;
  openChannel?: boolean;
  // Lineup lock + scheduler (see src/utils/scheduler.ts).
  suggestionsLocked?: boolean;
  scheduledAt?: string;
  // Greeter role (see src/utils/greeters.ts) — up to 2 user IDs, set via
  // `/host event greeters` and rotated by the host each event.
  greeters?: string[];
  // Facebook Page post mirroring this event (see src/social/facebookPublisher.ts).
  // Both are set together when the event is published and cleared together when
  // it's removed. The page ID is captured per event so later edits/cancellation
  // still reach the page the post actually lives on, even if the guild's
  // configured page changes afterwards.
  facebookPostId?: string;
  facebookPageId?: string;
  // True when the Facebook post is a flyer photo rather than a text post. A
  // photo's image can't be swapped, so edits to details printed on the flyer
  // replace the post instead of editing it (see applyFacebookEdit in gamenight.ts).
  facebookPostHasFlyer?: boolean;
  // The flyer photo behind a flyer post — reused as the cover image when the
  // host creates a matching Facebook Event (see src/social/facebookEventLink.ts).
  facebookPhotoId?: string;
}

export async function loadGameNights(): Promise<GameNight[]> {
  return readJson<GameNight[]>(FILE, []);
}

export async function saveGameNights(gamenights: GameNight[]): Promise<void> {
  await writeJson(FILE, gamenights);
}

export async function findGameNight(id: string): Promise<GameNight | undefined> {
  return (await loadGameNights()).find((g) => g.id === id);
}

export async function findGameNightByDiscordEventId(
  discordEventId: string,
): Promise<GameNight | undefined> {
  return (await loadGameNights()).find((g) => g.discordEventId === discordEventId);
}

export async function upsertGameNight(gamenight: GameNight): Promise<void> {
  const all = await loadGameNights();
  const idx = all.findIndex((g) => g.id === gamenight.id);
  if (idx >= 0) all[idx] = gamenight;
  else all.push(gamenight);
  await saveGameNights(all);
}
