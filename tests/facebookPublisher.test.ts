import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { GameNight } from '../src/utils/storage';

vi.mock('../src/social/facebookClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/social/facebookClient')>()),
  createPagePost: vi.fn(async () => '999_1'),
  createPagePhotoPost: vi.fn(async () => ({ postId: '999_photo', photoId: 'photo-9' })),
  updatePagePost: vi.fn(async () => {}),
  deletePagePost: vi.fn(async () => {}),
}));

import * as client from '../src/social/facebookClient';
import {
  buildFacebookPostMessage,
  facebookTokenEnvVar,
  getFacebookPageToken,
  isPostedToFacebook,
  markGameNightCancelledOnFacebook,
  publishGameNightToFacebook,
  removeGameNightFromFacebook,
  replaceGameNightOnFacebook,
  shouldPostToFacebook,
  stripDiscordMarkup,
  syncGameNightToFacebook,
} from '../src/social/facebookPublisher';

const PAGE_ID = '999';
const ENV = { [`FACEBOOK_PAGE_TOKEN_${PAGE_ID}`]: 'page-token' } as NodeJS.ProcessEnv;

function makeGameNight(overrides: Partial<GameNight> = {}): GameNight {
  return {
    id: 'gn-1',
    title: 'Board Game Bash',
    date: 'Saturday, August 22, 2026',
    time: '7:00 PM – 11:00 PM',
    location: 'Library Room 1',
    link: '',
    description: '',
    messageId: 'msg-1',
    channelId: 'chan-1',
    guildId: 'guild-1',
    discordEventId: null,
    eventChannelId: null,
    startTimeISO: '2026-08-22T23:00:00.000Z',
    endTimeISO: '2026-08-23T03:00:00.000Z',
    rsvps: { yes: ['user-1', 'user-2'], maybe: [], no: [] },
    createdBy: 'host-1',
    cancelled: false,
    archived: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(client.createPagePost).mockClear();
  vi.mocked(client.createPagePhotoPost).mockClear();
  vi.mocked(client.updatePagePost).mockClear();
  vi.mocked(client.deletePagePost).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('token lookup', () => {
  it('names the env var after the Page ID', () => {
    expect(facebookTokenEnvVar('123')).toBe('FACEBOOK_PAGE_TOKEN_123');
  });

  it('returns the trimmed token, or null when unset or blank', () => {
    expect(getFacebookPageToken(PAGE_ID, { FACEBOOK_PAGE_TOKEN_999: '  tok \n' })).toBe('tok');
    expect(getFacebookPageToken(PAGE_ID, {})).toBeNull();
    expect(getFacebookPageToken(PAGE_ID, { FACEBOOK_PAGE_TOKEN_999: '   ' })).toBeNull();
  });
});

describe('shouldPostToFacebook', () => {
  it('uses the explicit option when given', () => {
    expect(shouldPostToFacebook(true, { facebookPostByDefault: false })).toBe(true);
    expect(shouldPostToFacebook(false, { facebookPostByDefault: true })).toBe(false);
  });

  it('falls back to the server default, and to off when that is unset', () => {
    expect(shouldPostToFacebook(null, { facebookPostByDefault: true })).toBe(true);
    expect(shouldPostToFacebook(null, {})).toBe(false);
  });
});

describe('isPostedToFacebook', () => {
  it('requires both the post ID and the page ID', () => {
    expect(isPostedToFacebook({ facebookPostId: 'p', facebookPageId: 'x' })).toBe(true);
    expect(isPostedToFacebook({ facebookPostId: 'p' })).toBe(false);
    expect(isPostedToFacebook({})).toBe(false);
  });
});

describe('stripDiscordMarkup', () => {
  it('removes user, role, and channel mentions plus @everyone/@here', () => {
    expect(stripDiscordMarkup('Ask <@123> or <@!456> in <#789> <@&111> @everyone @here')).toBe('Ask or in');
  });

  it('turns custom emoji into :name: and drops bold/underline/strike markers', () => {
    expect(stripDiscordMarkup('**Bring** __snacks__ ~~not~~ <:meeple:123> <a:dice:456>')).toBe(
      'Bring snacks not :meeple: :dice:',
    );
  });

  it('keeps line breaks', () => {
    expect(stripDiscordMarkup('Line one\nLine two')).toBe('Line one\nLine two');
  });
});

describe('buildFacebookPostMessage', () => {
  it('includes title, date, time, and location', () => {
    const msg = buildFacebookPostMessage(makeGameNight());
    expect(msg).toContain('🎲 Board Game Bash');
    expect(msg).toContain('📅 Saturday, August 22, 2026');
    expect(msg).toContain('🕖 7:00 PM – 11:00 PM');
    expect(msg).toContain('📍 Library Room 1');
  });

  it('includes the description, link, and Discord invite when present', () => {
    const msg = buildFacebookPostMessage(
      makeGameNight({ description: 'Bring a friend!', link: 'https://maps.example/x' }),
      'https://discord.gg/rebels',
    );
    expect(msg).toContain('Bring a friend!');
    expect(msg).toContain('🔗 https://maps.example/x');
    expect(msg).toContain('RSVP and see the game lineup on our Discord: https://discord.gg/rebels');
  });

  it('omits empty optional lines', () => {
    const msg = buildFacebookPostMessage(makeGameNight({ location: '' }));
    expect(msg).not.toContain('📍');
    expect(msg).not.toContain('🔗');
    expect(msg).not.toContain('RSVP');
  });

  it('never includes RSVP names or user IDs', () => {
    const msg = buildFacebookPostMessage(makeGameNight(), 'https://discord.gg/rebels');
    expect(msg).not.toContain('user-1');
    expect(msg).not.toContain('user-2');
  });

  it('strips Discord mentions from the description so they do not leak', () => {
    const msg = buildFacebookPostMessage(makeGameNight({ description: 'Hosted by <@123456789>' }));
    expect(msg).not.toContain('<@');
    expect(msg).toContain('Hosted by');
  });

  it('falls back to "Game Night" for events saved before titles existed', () => {
    expect(buildFacebookPostMessage(makeGameNight({ title: undefined }))).toContain('🎲 Game Night');
  });

  it('leads with a CANCELLED banner and drops the RSVP invite when cancelled', () => {
    const msg = buildFacebookPostMessage(makeGameNight(), 'https://discord.gg/rebels', { cancelled: true });
    expect(msg.startsWith('❌ CANCELLED')).toBe(true);
    expect(msg).toContain('Board Game Bash');
    expect(msg).not.toContain('RSVP');
  });
});

describe('publishGameNightToFacebook', () => {
  it('creates a post on the configured Page and returns its IDs', async () => {
    const result = await publishGameNightToFacebook(
      makeGameNight(),
      { facebookPageId: PAGE_ID, discordInviteUrl: 'https://discord.gg/rebels' },
      null,
      ENV,
    );

    expect(result).toEqual({ status: 'posted', postId: '999_1', pageId: PAGE_ID, hasFlyer: false });
    expect(client.createPagePost).toHaveBeenCalledWith(
      PAGE_ID,
      'page-token',
      expect.stringContaining('https://discord.gg/rebels'),
    );
    expect(client.createPagePhotoPost).not.toHaveBeenCalled();
  });

  it('posts a photo captioned with the event text when a flyer is given', async () => {
    const flyer = Buffer.from('png-bytes');

    const result = await publishGameNightToFacebook(makeGameNight(), { facebookPageId: PAGE_ID }, flyer, ENV);

    expect(result).toEqual({ status: 'posted', postId: '999_photo', pageId: PAGE_ID, hasFlyer: true, photoId: 'photo-9' });
    expect(client.createPagePhotoPost).toHaveBeenCalledWith(
      PAGE_ID,
      'page-token',
      expect.stringContaining('🎲 Board Game Bash'),
      flyer,
    );
    expect(client.createPagePost).not.toHaveBeenCalled();
  });

  it('fails without calling Facebook when no Page is configured', async () => {
    const result = await publishGameNightToFacebook(makeGameNight(), {}, null, ENV);

    expect(result.status).toBe('failed');
    expect(result.status === 'failed' && result.reason).toContain('/admin facebook config');
    expect(client.createPagePost).not.toHaveBeenCalled();
  });

  it('fails with the env var name when the token is missing', async () => {
    const result = await publishGameNightToFacebook(makeGameNight(), { facebookPageId: PAGE_ID }, null, {});

    expect(result.status === 'failed' && result.reason).toContain('FACEBOOK_PAGE_TOKEN_999');
    expect(client.createPagePost).not.toHaveBeenCalled();
  });

  it('returns the Graph API reason instead of throwing', async () => {
    vi.mocked(client.createPagePost).mockRejectedValueOnce(new client.FacebookApiError('token expired', 190));

    const result = await publishGameNightToFacebook(makeGameNight(), { facebookPageId: PAGE_ID }, null, ENV);

    expect(result).toEqual({ status: 'failed', reason: 'token expired' });
  });

  it('returns a generic reason for unexpected errors instead of throwing', async () => {
    vi.mocked(client.createPagePost).mockRejectedValueOnce(new Error('boom'));

    const result = await publishGameNightToFacebook(makeGameNight(), { facebookPageId: PAGE_ID }, null, ENV);

    expect(result).toEqual({ status: 'failed', reason: 'unexpected error talking to Facebook' });
  });
});

describe('replaceGameNightOnFacebook', () => {
  const posted = () => makeGameNight({ facebookPostId: '999_old', facebookPageId: PAGE_ID, facebookPostHasFlyer: true });
  const flyer = Buffer.from('new-flyer');

  it('is a no-op for events that were never posted', async () => {
    expect(await replaceGameNightOnFacebook(makeGameNight(), {}, flyer, ENV)).toEqual({ status: 'not-posted' });
    expect(client.createPagePhotoPost).not.toHaveBeenCalled();
  });

  it('posts the new flyer first, then deletes the old post', async () => {
    const result = await replaceGameNightOnFacebook(posted(), {}, flyer, ENV);

    expect(result).toEqual({
      status: 'replaced',
      postId: '999_photo',
      pageId: PAGE_ID,
      hasFlyer: true,
      photoId: 'photo-9',
      oldPostRemoved: true,
    });
    expect(client.createPagePhotoPost).toHaveBeenCalledWith(PAGE_ID, 'page-token', expect.any(String), flyer);
    expect(client.deletePagePost).toHaveBeenCalledWith('999_old', 'page-token');
    expect(vi.mocked(client.createPagePhotoPost).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(client.deletePagePost).mock.invocationCallOrder[0],
    );
  });

  it('falls back to a text post when no flyer could be rendered', async () => {
    const result = await replaceGameNightOnFacebook(posted(), {}, null, ENV);

    expect(result.status === 'replaced' && result.hasFlyer).toBe(false);
    expect(client.createPagePost).toHaveBeenCalledTimes(1);
  });

  it('keeps the old post untouched when the new post fails', async () => {
    vi.mocked(client.createPagePhotoPost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));

    expect(await replaceGameNightOnFacebook(posted(), {}, flyer, ENV)).toEqual({ status: 'failed', reason: 'rate limited' });
    expect(client.deletePagePost).not.toHaveBeenCalled();
  });

  it('reports when the old post could not be deleted', async () => {
    vi.mocked(client.deletePagePost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));

    const result = await replaceGameNightOnFacebook(posted(), {}, flyer, ENV);

    expect(result.status === 'replaced' && result.oldPostRemoved).toBe(false);
  });

  it('treats an old post that is already gone as removed', async () => {
    vi.mocked(client.deletePagePost).mockRejectedValueOnce(new client.FacebookApiError('Unsupported delete request', 100));

    const result = await replaceGameNightOnFacebook(posted(), {}, flyer, ENV);

    expect(result.status === 'replaced' && result.oldPostRemoved).toBe(true);
  });

  it('reports a missing token without calling Facebook', async () => {
    const result = await replaceGameNightOnFacebook(posted(), {}, flyer, {});

    expect(result.status === 'failed' && result.reason).toContain('FACEBOOK_PAGE_TOKEN_999');
    expect(client.createPagePhotoPost).not.toHaveBeenCalled();
  });
});

describe('existing-post operations', () => {
  const posted = () => makeGameNight({ facebookPostId: '999_1', facebookPageId: PAGE_ID });

  it('are a no-op for events that were never posted', async () => {
    const gn = makeGameNight();
    expect(await syncGameNightToFacebook(gn, {}, ENV)).toEqual({ status: 'not-posted' });
    expect(await markGameNightCancelledOnFacebook(gn, {}, ENV)).toEqual({ status: 'not-posted' });
    expect(await removeGameNightFromFacebook(gn, ENV)).toEqual({ status: 'not-posted' });
    expect(client.updatePagePost).not.toHaveBeenCalled();
    expect(client.deletePagePost).not.toHaveBeenCalled();
  });

  it('sync re-renders the post with current details', async () => {
    const gn = posted();
    gn.location = 'New Venue';

    expect(await syncGameNightToFacebook(gn, {}, ENV)).toEqual({ status: 'synced' });
    expect(client.updatePagePost).toHaveBeenCalledWith('999_1', 'page-token', expect.stringContaining('📍 New Venue'));
  });

  it("uses the token for the Page the post lives on, not the guild's current Page", async () => {
    const gn = makeGameNight({ facebookPostId: '777_1', facebookPageId: '777' });

    await syncGameNightToFacebook(gn, {}, { FACEBOOK_PAGE_TOKEN_777: 'old-page-token' } as NodeJS.ProcessEnv);

    expect(client.updatePagePost).toHaveBeenCalledWith('777_1', 'old-page-token', expect.any(String));
  });

  it('cancel edits the post to a CANCELLED version', async () => {
    expect(await markGameNightCancelledOnFacebook(posted(), {}, ENV)).toEqual({ status: 'synced' });
    expect(client.updatePagePost).toHaveBeenCalledWith('999_1', 'page-token', expect.stringMatching(/^❌ CANCELLED/));
  });

  it('report a missing token rather than throwing', async () => {
    const result = await syncGameNightToFacebook(posted(), {}, {});
    expect(result.status === 'failed' && result.reason).toContain('FACEBOOK_PAGE_TOKEN_999');
  });

  it('report Graph API failures rather than throwing', async () => {
    vi.mocked(client.updatePagePost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));
    expect(await syncGameNightToFacebook(posted(), {}, ENV)).toEqual({ status: 'failed', reason: 'rate limited' });
  });

  it('remove deletes the post', async () => {
    expect(await removeGameNightFromFacebook(posted(), ENV)).toEqual({ status: 'synced' });
    expect(client.deletePagePost).toHaveBeenCalledWith('999_1', 'page-token');
  });

  it('remove treats a post that no longer exists on Facebook as removed', async () => {
    vi.mocked(client.deletePagePost).mockRejectedValueOnce(new client.FacebookApiError('Unsupported delete request', 100));
    expect(await removeGameNightFromFacebook(posted(), ENV)).toEqual({ status: 'synced' });
  });

  it('remove reports other delete failures', async () => {
    vi.mocked(client.deletePagePost).mockRejectedValueOnce(new client.FacebookApiError('rate limited', 4));
    expect(await removeGameNightFromFacebook(posted(), ENV)).toEqual({ status: 'failed', reason: 'rate limited' });
  });
});
