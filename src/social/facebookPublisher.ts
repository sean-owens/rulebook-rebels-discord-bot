// Mirrors game nights onto a guild's Facebook Page as ordinary Page posts
// (Facebook no longer allows creating real Events via its API — see
// facebookClient.ts). Discord stays the source of truth: the Facebook post is a
// read-only announcement pointing people back to Discord to RSVP, updated in
// place when the event is edited and marked CANCELLED (not deleted) when it's
// cancelled, so anyone who already saw it finds out.
//
// Every function here is best-effort and never throws — a Facebook outage or an
// expired token must never break creating/editing/cancelling the Discord event.
// Failures are logged and returned as a short reason the caller can show a host.
import { GameNight } from '../utils/storage';
import { GuildConfig } from '../utils/config';
import { createPagePost, createPagePhotoPost, updatePagePost, deletePagePost, FacebookApiError } from './facebookClient';

// Graph API "invalid parameter" — returned on DELETE when the post no longer
// exists (e.g. a Page admin already deleted it by hand on Facebook).
const OBJECT_MISSING_CODE = 100;

// photoId is set only for flyer (photo) posts — it's the uploaded flyer image,
// reusable as a Facebook Event cover (see facebookEventLink.ts).
interface CreatedPost {
  postId: string;
  pageId: string;
  hasFlyer: boolean;
  photoId?: string;
}

export type FacebookPublishResult = ({ status: 'posted' } & CreatedPost) | { status: 'failed'; reason: string };

export type FacebookReplaceResult =
  | ({ status: 'replaced'; oldPostRemoved: boolean } & CreatedPost)
  | { status: 'not-posted' }
  | { status: 'failed'; reason: string };

export type FacebookSyncResult =
  | { status: 'synced' }
  | { status: 'not-posted' } // event has no Facebook post — nothing to do
  | { status: 'failed'; reason: string };

// The Page access token is a secret, so it lives in an env var named after the
// Page rather than in per-guild config (which is stored in S3). Keying by Page
// ID keeps this multi-server: each guild's configured Page has its own token.
export function facebookTokenEnvVar(pageId: string): string {
  return `FACEBOOK_PAGE_TOKEN_${pageId}`;
}

export function getFacebookPageToken(pageId: string, env: NodeJS.ProcessEnv = process.env): string | null {
  return env[facebookTokenEnvVar(pageId)]?.trim() || null;
}

export function isPostedToFacebook(gn: Pick<GameNight, 'facebookPostId' | 'facebookPageId'>): boolean {
  return Boolean(gn.facebookPostId && gn.facebookPageId);
}

// Resolves /host event create's `facebook` option: an explicit true/false from
// the host wins, otherwise fall back to the server's default (off if unset).
export function shouldPostToFacebook(
  option: boolean | null,
  config: Pick<GuildConfig, 'facebookPostByDefault'>,
): boolean {
  return option ?? config.facebookPostByDefault ?? false;
}

// Event fields are typed for Discord, so they can carry markup that's
// meaningless (or a privacy leak, in the case of mentions) on Facebook.
export function stripDiscordMarkup(text: string): string {
  return text
    .replace(/<a?:(\w+):\d+>/g, ':$1:') // custom emoji → :name:
    .replace(/<(@[!&]?|#)\d+>/g, '') // user/role/channel mentions
    .replace(/@(everyone|here)\b/g, '')
    .replace(/\*\*|__|~~/g, '') // bold/underline/strikethrough markers
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

// The post text. Deliberately excludes RSVP names (Facebook posts are public);
// a going count could be added here later, but would mean editing the post on
// every RSVP click.
export function buildFacebookPostMessage(
  gn: GameNight,
  inviteUrl?: string,
  opts: { cancelled?: boolean } = {},
): string {
  const lines: string[] = [];
  if (opts.cancelled) lines.push('❌ CANCELLED — this event is no longer happening.', '');

  lines.push(`🎲 ${stripDiscordMarkup(gn.title ?? 'Game Night') || 'Game Night'}`, '');
  lines.push(`📅 ${gn.date}`, `🕖 ${gn.time}`);
  const location = stripDiscordMarkup(gn.location);
  if (location) lines.push(`📍 ${location}`);

  const description = stripDiscordMarkup(gn.description);
  if (description) lines.push('', description);
  if (gn.link) lines.push('', `🔗 ${gn.link}`);
  // No point inviting people to RSVP for an event that's been called off.
  if (inviteUrl && !opts.cancelled) {
    lines.push('', `💬 RSVP and see the game lineup on our Discord: ${inviteUrl}`);
  }
  return lines.join('\n');
}

function missingTokenReason(pageId: string): string {
  return `no access token is set for Facebook Page ${pageId} — add the \`${facebookTokenEnvVar(pageId)}\` env var`;
}

function reasonFrom(err: unknown): string {
  return err instanceof FacebookApiError ? err.message : 'unexpected error talking to Facebook';
}

function logFailure(action: string, gn: GameNight, reason: string, err?: unknown): void {
  console.warn(`Facebook ${action} failed for game night ${gn.id}: ${reason}`, err ?? '');
}

// Creates the post on `pageId`: a photo post captioned with the event text when
// a flyer is given, otherwise a plain text post.
async function createEventPost(
  pageId: string,
  token: string,
  gn: GameNight,
  inviteUrl: string | undefined,
  flyer: Buffer | null,
): Promise<CreatedPost> {
  const message = buildFacebookPostMessage(gn, inviteUrl);
  if (flyer) {
    const { postId, photoId } = await createPagePhotoPost(pageId, token, message, flyer);
    return { postId, pageId, hasFlyer: true, photoId };
  }
  return { postId: await createPagePost(pageId, token, message), pageId, hasFlyer: false };
}

export async function publishGameNightToFacebook(
  gn: GameNight,
  config: Pick<GuildConfig, 'facebookPageId' | 'discordInviteUrl'>,
  flyer: Buffer | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FacebookPublishResult> {
  const pageId = config.facebookPageId;
  if (!pageId) {
    return {
      status: 'failed',
      reason: "Facebook isn't connected on this server — an admin can set it up with `/admin facebook config`",
    };
  }
  const token = getFacebookPageToken(pageId, env);
  if (!token) {
    const reason = missingTokenReason(pageId);
    logFailure('publish', gn, reason);
    return { status: 'failed', reason };
  }

  try {
    return { status: 'posted', ...(await createEventPost(pageId, token, gn, config.discordInviteUrl, flyer)) };
  } catch (err) {
    const reason = reasonFrom(err);
    logFailure('publish', gn, reason, err);
    return { status: 'failed', reason };
  }
}

// Swaps the event's post for a new one — used when the flyer image changed,
// since a photo post's image can't be edited. Posts the new one first and only
// then deletes the old, so a failure never leaves the event with no post at all.
// The old post's likes/comments don't carry over; callers should say so.
export async function replaceGameNightOnFacebook(
  gn: GameNight,
  config: Pick<GuildConfig, 'discordInviteUrl'>,
  flyer: Buffer | null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FacebookReplaceResult> {
  if (!gn.facebookPostId || !gn.facebookPageId) return { status: 'not-posted' };
  const pageId = gn.facebookPageId;
  const token = getFacebookPageToken(pageId, env);
  if (!token) {
    const reason = missingTokenReason(pageId);
    logFailure('replace', gn, reason);
    return { status: 'failed', reason };
  }

  let created: CreatedPost;
  try {
    created = await createEventPost(pageId, token, gn, config.discordInviteUrl, flyer);
  } catch (err) {
    const reason = reasonFrom(err);
    logFailure('replace', gn, reason, err);
    return { status: 'failed', reason };
  }

  let oldPostRemoved = true;
  try {
    await deletePagePost(gn.facebookPostId, token);
  } catch (err) {
    if (!(err instanceof FacebookApiError && err.code === OBJECT_MISSING_CODE)) {
      oldPostRemoved = false;
      logFailure('remove old post during replace', gn, reasonFrom(err), err);
    }
  }
  return { status: 'replaced', ...created, oldPostRemoved };
}

// Runs `action` against the event's existing post, using the token for the
// Page that post lives on (not necessarily the guild's current Page).
async function withExistingPost(
  gn: GameNight,
  actionName: string,
  env: NodeJS.ProcessEnv,
  action: (postId: string, token: string) => Promise<void>,
): Promise<FacebookSyncResult> {
  if (!gn.facebookPostId || !gn.facebookPageId) return { status: 'not-posted' };
  const token = getFacebookPageToken(gn.facebookPageId, env);
  if (!token) {
    const reason = missingTokenReason(gn.facebookPageId);
    logFailure(actionName, gn, reason);
    return { status: 'failed', reason };
  }
  try {
    await action(gn.facebookPostId, token);
    return { status: 'synced' };
  } catch (err) {
    const reason = reasonFrom(err);
    logFailure(actionName, gn, reason, err);
    return { status: 'failed', reason };
  }
}

// Re-renders the post after the event's details changed.
export function syncGameNightToFacebook(
  gn: GameNight,
  config: Pick<GuildConfig, 'discordInviteUrl'>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FacebookSyncResult> {
  return withExistingPost(gn, 'sync', env, (postId, token) =>
    updatePagePost(postId, token, buildFacebookPostMessage(gn, config.discordInviteUrl)),
  );
}

export function markGameNightCancelledOnFacebook(
  gn: GameNight,
  config: Pick<GuildConfig, 'discordInviteUrl'>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FacebookSyncResult> {
  return withExistingPost(gn, 'cancel', env, (postId, token) =>
    updatePagePost(postId, token, buildFacebookPostMessage(gn, config.discordInviteUrl, { cancelled: true })),
  );
}

// Deletes the post outright (a host un-publishing via /host event edit
// facebook:false). A post that's already gone counts as removed, so the event
// doesn't stay stuck pointing at a post that no longer exists.
export function removeGameNightFromFacebook(
  gn: GameNight,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FacebookSyncResult> {
  return withExistingPost(gn, 'remove', env, async (postId, token) => {
    try {
      await deletePagePost(postId, token);
    } catch (err) {
      if (err instanceof FacebookApiError && err.code === OBJECT_MISSING_CODE) return;
      throw err;
    }
  });
}
