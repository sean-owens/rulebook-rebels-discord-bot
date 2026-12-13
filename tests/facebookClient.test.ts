import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createPagePost,
  createPagePhotoPost,
  getPostComments,
  hideComment,
  replyToComment,
  updatePagePost,
  deletePagePost,
  fetchPageName,
  describeFacebookError,
  FacebookApiError,
  FACEBOOK_GRAPH_API_VERSION,
} from '../src/social/facebookClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('facebookClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('createPagePost POSTs the message to the Page feed and returns the new post ID', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: '111_222' }));

    const id = await createPagePost('111', 'secret-token', 'Hello Facebook');

    expect(id).toBe('111_222');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://graph.facebook.com/${FACEBOOK_GRAPH_API_VERSION}/111/feed`);
    expect(init.method).toBe('POST');
    expect(new URLSearchParams(init.body).get('message')).toBe('Hello Facebook');
  });

  it('sends the token in the Authorization header, never in the URL or body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: '111_222' }));

    await createPagePost('111', 'secret-token', 'Hello');

    const [url, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe('Bearer secret-token');
    expect(url).not.toContain('secret-token');
    expect(String(init.body)).not.toContain('secret-token');
  });

  it('createPagePhotoPost uploads the image as multipart and returns the feed post and photo IDs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'photo-1', post_id: '111_333' }));
    const image = Buffer.from('png-bytes');

    const ids = await createPagePhotoPost('111', 'secret-token', 'Flyer caption', image);

    expect(ids).toEqual({ postId: '111_333', photoId: 'photo-1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://graph.facebook.com/${FACEBOOK_GRAPH_API_VERSION}/111/photos`);
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get('caption')).toBe('Flyer caption');
    const source = init.body.get('source') as File;
    expect(Buffer.from(await source.arrayBuffer()).equals(image)).toBe(true);
    // fetch must set the multipart boundary itself; a hardcoded Content-Type would break it.
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.headers.Authorization).toBe('Bearer secret-token');
  });

  it('createPagePhotoPost fails clearly if Facebook returns no post ID', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'photo-1' }));

    const err = await createPagePhotoPost('111', 'tok', 'x', Buffer.from('png')).catch((e) => e);

    expect(err).toBeInstanceOf(FacebookApiError);
  });

  it('getPostComments asks for the newest top-level comments with their text and author', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [{ id: 'c1', message: 'Catan' }] }));

    expect(await getPostComments('111_222', 'tok')).toEqual([{ id: 'c1', message: 'Catan' }]);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toMatch(/\/111_222\/comments$/);
    expect(url.searchParams.get('filter')).toBe('toplevel');
    expect(url.searchParams.get('order')).toBe('reverse_chronological');
    expect(url.searchParams.get('fields')).toBe('id,message,from');
  });

  it('hideComment sets is_hidden', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }));

    await hideComment('c1', 'tok');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/c1$/);
    expect(new URLSearchParams(init.body).get('is_hidden')).toBe('true');
  });

  it("hideComment confirms the hidden state when Facebook reports an 'unknown error'", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'An unknown error occurred', code: 1 } }, 400))
      .mockResolvedValueOnce(jsonResponse({ is_hidden: true, id: 'c1' }));

    await expect(hideComment('c1', 'tok')).resolves.toBeUndefined();
  });

  it('hideComment throws when the comment really is not hidden', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'An unknown error occurred', code: 1 } }, 400))
      .mockResolvedValueOnce(jsonResponse({ is_hidden: false, id: 'c1' }));

    await expect(hideComment('c1', 'tok')).rejects.toBeInstanceOf(FacebookApiError);
  });

  it('hideComment passes other errors straight through', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: { message: 'Permissions error', code: 200 } }, 403));

    await expect(hideComment('c1', 'tok')).rejects.toMatchObject({ code: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('replyToComment posts a reply under the comment', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'reply-1' }));

    expect(await replyToComment('c1', 'tok', '✅ Correct!')).toBe('reply-1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/c1\/comments$/);
    expect(new URLSearchParams(init.body).get('message')).toBe('✅ Correct!');
  });

  it('updatePagePost POSTs the new message to the post itself', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }));

    await updatePagePost('111_222', 'tok', 'Edited');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/111_222$/);
    expect(init.method).toBe('POST');
    expect(new URLSearchParams(init.body).get('message')).toBe('Edited');
  });

  it('deletePagePost sends a DELETE to the post', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }));

    await deletePagePost('111_222', 'tok');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/111_222$/);
    expect(init.method).toBe('DELETE');
  });

  it('fetchPageName GETs the Page name field', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ name: 'Rulebook Rebels', id: '111' }));

    expect(await fetchPageName('111', 'tok')).toBe('Rulebook Rebels');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/111\?fields=name$/);
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('throws a FacebookApiError carrying the Graph error code on an error response', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { message: 'Error validating access token', code: 190 } }, 400),
    );

    const err = await createPagePost('111', 'tok', 'x').catch((e) => e);

    expect(err).toBeInstanceOf(FacebookApiError);
    expect(err.code).toBe(190);
    expect(err.message).toContain('invalid or expired');
  });

  it('falls back to the HTTP status when an error response has no JSON body', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }));

    const err = await createPagePost('111', 'tok', 'x').catch((e) => e);

    expect(err).toBeInstanceOf(FacebookApiError);
    expect(err.code).toBeNull();
    expect(err.message).toBe('HTTP 502');
  });

  it('wraps network failures in a FacebookApiError', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

    const err = await createPagePost('111', 'tok', 'x').catch((e) => e);

    expect(err).toBeInstanceOf(FacebookApiError);
    expect(err.message).toBe('could not reach Facebook');
  });

  it('reports a timeout distinctly from other network failures', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));

    const err = await createPagePost('111', 'tok', 'x').catch((e) => e);

    expect(err.message).toBe('Facebook took too long to respond');
  });
});

describe('describeFacebookError', () => {
  it('explains an invalid/expired token (code 190)', () => {
    expect(describeFacebookError(190, 'raw')).toContain('invalid or expired');
  });

  it.each([10, 200])('explains a missing permission (code %i)', (code) => {
    expect(describeFacebookError(code, 'raw')).toContain('pages_manage_posts');
  });

  it.each([4, 17, 32, 613])('explains rate limiting (code %i)', (code) => {
    expect(describeFacebookError(code, 'raw')).toContain('rate-limiting');
  });

  it('passes through the raw message for other codes', () => {
    expect(describeFacebookError(100, 'Unsupported post request')).toBe('Unsupported post request');
  });

  it('never returns an empty reason', () => {
    expect(describeFacebookError(null, '')).toBe('unknown Facebook error');
  });
});
