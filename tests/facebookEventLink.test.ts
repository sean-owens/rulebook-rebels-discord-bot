import { describe, it, expect } from 'vitest';
import type { GameNight } from '../src/utils/storage';
import {
  buildFacebookEventCreateUrl,
  buildFacebookEventDescription,
  facebookEventLinkLine,
  MAX_EVENT_LINK_LENGTH,
  stripEmoji,
} from '../src/social/facebookEventLink';

function makeGameNight(overrides: Partial<GameNight> = {}): GameNight {
  return {
    id: 'gn-1',
    title: 'Board Game Bash',
    date: 'Sunday, December 13, 2026',
    time: '12:00 PM – 5:00 PM',
    location: '1000 Cypress Gardens Lane',
    link: '',
    description: 'Bring a friend!',
    messageId: '',
    channelId: '',
    guildId: 'guild-1',
    discordEventId: null,
    eventChannelId: null,
    startTimeISO: '2026-12-13T17:00:00.000Z',
    endTimeISO: '2026-12-13T22:00:00.000Z',
    rsvps: { yes: ['user-1'], maybe: [], no: [] },
    createdBy: 'host-1',
    cancelled: false,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    facebookPostId: '1593912883797361_122094117477589194',
    facebookPageId: '1593912883797361',
    facebookPhotoId: '122094117459589194',
    ...overrides,
  };
}

const params = (url: string) => new URL(url).searchParams;

describe('stripEmoji', () => {
  it('removes emoji (which Facebook\'s event form shows as �) but keeps ordinary punctuation', () => {
    expect(stripEmoji('🎲 Game – Night 📍 here 👨‍👩‍👧 ❤️')).toBe('Game – Night here ❤');
  });

  it('cleans up the leading spaces left at line starts', () => {
    expect(stripEmoji('📅 Sunday\n🕖 Noon')).toBe('Sunday\nNoon');
  });
});

describe('buildFacebookEventDescription', () => {
  it('includes the date/time, location (the form cannot pre-fill it), description, and invite', () => {
    const text = buildFacebookEventDescription(makeGameNight({ link: 'https://maps.example' }), 'https://discord.gg/rebels');
    expect(text).toContain('Sunday, December 13, 2026, 12:00 PM – 5:00 PM');
    expect(text).toContain('Location: 1000 Cypress Gardens Lane');
    expect(text).toContain('Bring a friend!');
    expect(text).toContain('https://maps.example');
    expect(text).toContain('RSVP and see the game lineup on our Discord: https://discord.gg/rebels');
  });

  it('contains no emoji, Discord mentions, or RSVP names', () => {
    const text = buildFacebookEventDescription(makeGameNight({ description: '🎉 Hosted by <@123> **tonight**' }));
    expect(text).toContain('Hosted by tonight');
    expect(text).not.toMatch(/[\u{10000}-\u{10FFFF}]/u);
    expect(text).not.toContain('<@');
    expect(text).not.toContain('user-1');
  });

  it('omits empty optional lines', () => {
    const text = buildFacebookEventDescription(makeGameNight({ location: '', description: '' }));
    expect(text).toBe('Sunday, December 13, 2026, 12:00 PM – 5:00 PM');
  });
});

describe('buildFacebookEventCreateUrl', () => {
  it('pre-fills the name, exact start/end times, cover photo, and tagged post', () => {
    const url = buildFacebookEventCreateUrl(makeGameNight());
    expect(url.startsWith('https://www.facebook.com/events/create/?')).toBe(true);
    const p = params(url);
    expect(p.get('default_title')).toBe('Board Game Bash');
    expect(p.get('default_start_time')).toBe(String(Date.UTC(2026, 11, 13, 17) / 1000));
    expect(p.get('default_end_time')).toBe(String(Date.UTC(2026, 11, 13, 22) / 1000));
    expect(p.get('default_theme_photo_id')).toBe('122094117459589194');
    // The form wants the bare post ID, not the Graph API's "<pageId>_<postId>".
    expect(p.get('post_id')).toBe('122094117477589194');
  });

  // Regression: with post_id alone, the form claimed the post would be tagged
  // but the event came out separate from it — a duplicate-looking post + event.
  it("opens the form the way Facebook's own prompt does, so the event attaches to the post", () => {
    expect(params(buildFacebookEventCreateUrl(makeGameNight())).get('dialog_entry_point')).toBe('page_intercept_notif');
  });

  it('leaves out the end time, cover photo, and post when the event has none', () => {
    const p = params(
      buildFacebookEventCreateUrl(
        makeGameNight({ endTimeISO: null, facebookPhotoId: undefined, facebookPostId: undefined }),
      ),
    );
    expect(p.has('default_end_time')).toBe(false);
    expect(p.has('default_theme_photo_id')).toBe(false);
    expect(p.has('post_id')).toBe(false);
    expect(p.has('dialog_entry_point')).toBe(false);
  });

  it('shortens only the description when the link would be too long', () => {
    const url = buildFacebookEventCreateUrl(makeGameNight({ description: 'Long text. '.repeat(400) }));
    expect(url.length).toBeLessThanOrEqual(MAX_EVENT_LINK_LENGTH);
    const p = params(url);
    expect(p.get('default_description')!.endsWith('…')).toBe(true);
    expect(p.get('default_theme_photo_id')).toBe('122094117459589194');
    expect(p.get('post_id')).toBe('122094117477589194');
  });
});

describe('facebookEventLinkLine', () => {
  it('is a clickable markdown link that says what still needs adding', () => {
    const line = facebookEventLinkLine(makeGameNight());
    expect(line).toMatch(/\[Create a matching Facebook Event\]\(https:\/\/www\.facebook\.com\/events\/create\/\?[^)]+\)/);
    expect(line).toContain('flyer');
    expect(line).toContain('choose "In person" and add the location');
  });

  // Facebook ignores default_end_time, so the host is told the exact end time to set.
  it('tells the host the end time to set by hand', () => {
    expect(facebookEventLinkLine(makeGameNight())).toContain('set it to 5:00 PM');
  });

  it('only asks for the location when the event has no end time to show', () => {
    const line = facebookEventLinkLine(makeGameNight({ time: '12:00 PM' }));
    expect(line).not.toContain('End date and time');
    expect(line).toContain("add the location (it's in the details to copy), and tap Create");
  });

  it('does not promise a flyer cover when there is no flyer photo', () => {
    expect(facebookEventLinkLine(makeGameNight({ facebookPhotoId: undefined }))).not.toContain('flyer');
  });
});
