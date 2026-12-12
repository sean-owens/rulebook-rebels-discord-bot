// Thin HTTP wrapper around the Facebook Graph API endpoints this bot uses for
// mirroring events onto a Facebook Page (see facebookPublisher.ts for the
// game-night-level logic built on top of it). Every function here is a single
// network side effect, kept separate so it can be mocked in tests and swapped
// out independently of the post-building/sync rules.
//
// Notes on the Graph API (verify against developers.facebook.com before
// changing anything here — Meta deprecates endpoints regularly):
// - Creating real Facebook *Events* via the API was removed years ago, so the
//   bot publishes ordinary Page posts instead.
// - Page posts can be edited in place (POST /{post-id} with a new `message`)
//   and deleted (DELETE /{post-id}); both need a Page access token with
//   `pages_manage_posts`.

// Bump deliberately: each Graph API version is supported for ~2 years.
export const FACEBOOK_GRAPH_API_VERSION = 'v25.0';
const GRAPH_BASE_URL = `https://graph.facebook.com/${FACEBOOK_GRAPH_API_VERSION}`;

// Event creation/edit replies are already deferred, but there's no reason to let a
// slow Graph API hold an interaction open for long — fail and report instead.
const REQUEST_TIMEOUT_MS = 10_000;

// Graph API error codes worth translating into an actionable message for hosts/admins.
// See https://developers.facebook.com/docs/graph-api/guides/error-handling
const INVALID_TOKEN_CODE = 190;
const PERMISSION_CODES = new Set([10, 200]);
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);

export class FacebookApiError extends Error {
  constructor(
    message: string,
    readonly code: number | null,
  ) {
    super(message);
    this.name = 'FacebookApiError';
  }
}

interface GraphErrorBody {
  error?: { message?: string; code?: number };
}

// Turns a raw Graph API failure into a short explanation an admin can act on —
// shown in ephemeral replies, so it must never include the access token.
export function describeFacebookError(code: number | null, rawMessage: string): string {
  if (code === INVALID_TOKEN_CODE) {
    return 'the Facebook Page access token is invalid or expired — generate a new one and update the env var';
  }
  if (code !== null && PERMISSION_CODES.has(code)) {
    return 'the access token is missing the `pages_manage_posts` permission for this Page';
  }
  if (code !== null && RATE_LIMIT_CODES.has(code)) {
    return 'Facebook is rate-limiting requests right now — try again in a few minutes';
  }
  return rawMessage || 'unknown Facebook error';
}

async function graphRequest<T>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  token: string,
  params: Record<string, string> | FormData = {},
): Promise<T> {
  // Token goes in the Authorization header (never the URL) so it can't leak
  // into request logs or error messages that echo the URL.
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let url = `${GRAPH_BASE_URL}/${path}`;
  let body: URLSearchParams | FormData | undefined;
  if (params instanceof FormData) {
    body = params; // fetch sets the multipart Content-Type (with boundary) itself
  } else if (method === 'POST') {
    body = new URLSearchParams(params);
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  } else if (Object.keys(params).length > 0) {
    url += `?${new URLSearchParams(params).toString()}`;
  }

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (err) {
    const reason = (err as Error)?.name === 'TimeoutError' ? 'Facebook took too long to respond' : 'could not reach Facebook';
    throw new FacebookApiError(reason, null);
  }

  const json = (await res.json().catch(() => ({}))) as T & GraphErrorBody;
  if (!res.ok || json.error) {
    const code = json.error?.code ?? null;
    throw new FacebookApiError(describeFacebookError(code, json.error?.message ?? `HTTP ${res.status}`), code);
  }
  return json;
}

// Publishes a text post to the Page's feed. Returns the new post's ID
// (Graph API format: "<pageId>_<postId>").
export async function createPagePost(pageId: string, token: string, message: string): Promise<string> {
  const json = await graphRequest<{ id: string }>('POST', `${pageId}/feed`, token, { message });
  return json.id;
}

// Publishes a photo post (e.g. an event flyer) with `caption` as its text.
// Returns both IDs: `postId` (the feed post) is what updatePagePost/
// deletePagePost work with — editing a photo post's text via the post ID was
// confirmed against the live API, while editing the photo object's caption is
// refused (#3, "Application does not have the capability"). `photoId` is the
// photo itself, which can be reused, e.g. as a Facebook Event's cover image.
export async function createPagePhotoPost(
  pageId: string,
  token: string,
  caption: string,
  image: Buffer,
  filename = 'flyer.png',
): Promise<{ postId: string; photoId: string }> {
  const form = new FormData();
  form.set('caption', caption);
  form.set('source', new Blob([new Uint8Array(image)], { type: 'image/png' }), filename);
  const json = await graphRequest<{ id: string; post_id?: string }>('POST', `${pageId}/photos`, token, form);
  if (!json.post_id) throw new FacebookApiError('Facebook accepted the photo but did not return a post ID', null);
  return { postId: json.post_id, photoId: json.id };
}

export async function updatePagePost(postId: string, token: string, message: string): Promise<void> {
  await graphRequest('POST', postId, token, { message });
}

export async function deletePagePost(postId: string, token: string): Promise<void> {
  await graphRequest('DELETE', postId, token);
}

// ── Comments (the Facebook board game challenge's guesses) ────────────────────
// Need pages_read_user_content (read) and pages_manage_engagement (hide/reply).
// With Standard Access, `from` is only returned for people with a role on the
// Meta app — everyone else's comments come back anonymous, which is why the
// Facebook challenge counts guesses instead of attributing them.

export interface PageComment {
  id: string;
  message: string;
  from?: { id: string; name: string };
}

// The post's newest top-level comments (replies to comments aren't guesses).
export async function getPostComments(postId: string, token: string, limit = 100): Promise<PageComment[]> {
  const json = await graphRequest<{ data: PageComment[] }>('GET', `${postId}/comments`, token, {
    fields: 'id,message,from',
    filter: 'toplevel',
    order: 'reverse_chronological',
    limit: String(limit),
  });
  return json.data ?? [];
}

// Graph API's generic "unknown error" — seen once (2026-12-12) on a hide that
// had actually taken effect, so it's verified rather than trusted.
const UNKNOWN_ERROR_CODE = 1;

// Hides a comment from everyone except its author and their friends (verified
// against the live API: replies under a hidden comment are hidden the same
// way). Confirms the hidden state when Facebook reports an unknown error, and
// throws if the comment isn't actually hidden.
export async function hideComment(commentId: string, token: string): Promise<void> {
  try {
    await graphRequest('POST', commentId, token, { is_hidden: 'true' });
    return;
  } catch (err) {
    if (!(err instanceof FacebookApiError && err.code === UNKNOWN_ERROR_CODE)) throw err;
  }
  const state = await graphRequest<{ is_hidden?: boolean }>('GET', commentId, token, { fields: 'is_hidden' });
  if (!state.is_hidden) throw new FacebookApiError('Facebook could not hide the comment', UNKNOWN_ERROR_CODE);
}

export async function replyToComment(commentId: string, token: string, message: string): Promise<string> {
  const json = await graphRequest<{ id: string }>('POST', `${commentId}/comments`, token, { message });
  return json.id;
}

// Read-only check used by /admin facebook test — confirms the token can see the
// Page and returns its display name, without posting anything.
export async function fetchPageName(pageId: string, token: string): Promise<string> {
  const json = await graphRequest<{ name?: string }>('GET', pageId, token, { fields: 'name' });
  return json.name ?? pageId;
}
