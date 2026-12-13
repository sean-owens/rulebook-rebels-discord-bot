import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Resvg } from '@resvg/resvg-js';
import type { GameNight } from '../src/utils/storage';
import {
  buildFlyerTree,
  DEFAULT_FLYER_THEME,
  fontSizeFor,
  FLYER_HEIGHT,
  FLYER_WIDTH,
  renderFlyer,
  truncateText,
  TITLE_MAX_CHARS,
  FlyerContent,
} from '../src/flyer/renderFlyer';
import {
  buildEventFlyerContent,
  detectLogoMimeType,
  facebookPageUrl,
  flyerFieldsChanged,
  flyerThemeFor,
  generateEventFlyer,
  isValidHexColor,
  loadFlyerLogo,
  MAX_LOGO_BYTES,
  ordinalDay,
  removeFlyerLogo,
  saveFlyerLogo,
} from '../src/flyer/eventFlyer';
import { getGuildConfig } from '../src/utils/config';

// A real (tiny) PNG, rendered rather than hand-written so it's guaranteed valid.
const TINY_PNG = Buffer.from(
  new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="red"/></svg>')
    .render()
    .asPng(),
);

function pngSize(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

function makeGameNight(overrides: Partial<GameNight> = {}): GameNight {
  return {
    id: 'gn-flyer',
    title: 'Board Game Bash',
    date: 'Saturday, December 12, 2026',
    time: '7:00 PM – 11:00 PM',
    location: 'Library Room 1',
    link: '',
    description: 'Bring a friend!',
    messageId: '',
    channelId: '',
    guildId: 'guild-flyer',
    discordEventId: null,
    eventChannelId: null,
    // 03:00 UTC on Dec 13 = 10pm Dec 12 in New York (behind UTC).
    startTimeISO: '2026-12-13T03:00:00.000Z',
    endTimeISO: '2026-12-13T07:00:00.000Z',
    rsvps: { yes: [], maybe: [], no: [] },
    createdBy: 'host-1',
    cancelled: false,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeContent(overrides: Partial<FlyerContent> = {}): FlyerContent {
  return {
    groupName: 'Rulebook Rebels',
    title: 'Board Game Bash',
    weekday: 'Saturday',
    dateLabel: 'December 12th',
    timeLabel: '7:00 PM – 11:00 PM',
    location: 'Library Room 1',
    description: 'Bring a friend!',
    logo: null,
    discordUrl: 'https://discord.gg/rebels',
    facebookUrl: facebookPageUrl('123456789'),
    theme: DEFAULT_FLYER_THEME,
    ...overrides,
  };
}

describe('text fitting', () => {
  it('truncateText leaves short text alone and ellipsises long text within the limit', () => {
    expect(truncateText('Short', 10)).toBe('Short');
    const cut = truncateText('a'.repeat(50), 10);
    expect(cut).toHaveLength(10);
    expect(cut.endsWith('…')).toBe(true);
  });

  it('truncateText collapses whitespace and newlines', () => {
    expect(truncateText('  one\n\ntwo   three ', 50)).toBe('one two three');
  });

  it('fontSizeFor picks the first tier that fits, and the last tier for anything longer', () => {
    const tiers: [number, number][] = [[5, 40], [10, 30]];
    expect(fontSizeFor('abc', tiers)).toBe(40);
    expect(fontSizeFor('abcdefgh', tiers)).toBe(30);
    expect(fontSizeFor('a'.repeat(50), tiers)).toBe(30);
  });
});

describe('ordinalDay', () => {
  it.each([
    [1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'],
    [21, '21st'], [22, '22nd'], [23, '23rd'], [30, '30th'], [31, '31st'],
  ])('%i → %s', (day, expected) => {
    expect(ordinalDay(day)).toBe(expected);
  });
});

describe('detectLogoMimeType', () => {
  it('recognises PNG and JPEG by their bytes', () => {
    expect(detectLogoMimeType(TINY_PNG)).toBe('image/png');
    expect(detectLogoMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('image/jpeg');
  });

  it('rejects anything else, whatever it claims to be', () => {
    expect(detectLogoMimeType(Buffer.from('GIF89a...'))).toBeNull();
    expect(detectLogoMimeType(Buffer.from('<svg></svg>'))).toBeNull();
    expect(detectLogoMimeType(Buffer.alloc(0))).toBeNull();
  });
});

describe('theme', () => {
  it('isValidHexColor accepts #rrggbb only', () => {
    expect(isValidHexColor('#5B9AA6')).toBe(true);
    expect(isValidHexColor('5b9aa6')).toBe(false);
    expect(isValidHexColor('#fff')).toBe(false);
    expect(isValidHexColor('teal')).toBe(false);
  });

  it('flyerThemeFor uses configured colours and falls back to the defaults per colour', () => {
    expect(flyerThemeFor({})).toEqual(DEFAULT_FLYER_THEME);
    expect(flyerThemeFor({ flyerBackgroundColor: '#000000', flyerTextColor: '' })).toEqual({
      ...DEFAULT_FLYER_THEME,
      background: '#000000',
    });
  });
});

describe('flyerFieldsChanged', () => {
  const base = makeGameNight();

  it('is false when nothing printed on the flyer changed', () => {
    expect(flyerFieldsChanged(base, { ...base })).toBe(false);
  });

  it.each([
    ['title', { title: 'Other' }],
    ['start time', { startTimeISO: '2026-12-14T03:00:00.000Z' }],
    ['end time', { endTimeISO: '2026-12-13T08:00:00.000Z' }],
    ['location', { location: 'Elsewhere' }],
    ['description', { description: 'New text' }],
  ])('is true when the %s changes', (_label, change) => {
    expect(flyerFieldsChanged(base, { ...base, ...change })).toBe(true);
  });

  it('ignores fields that are not on the flyer (e.g. the link)', () => {
    expect(flyerFieldsChanged(base, { ...base, link: 'https://maps.example' } as GameNight)).toBe(false);
  });
});

describe('buildEventFlyerContent', () => {
  it('formats the weekday and date in the guild timezone, not UTC', () => {
    const content = buildEventFlyerContent(makeGameNight(), { timezone: 'America/New_York' }, 'Rebels', null);
    // 03:00 UTC Sunday Dec 13 is still Saturday Dec 12 in New York.
    expect(content.weekday).toBe('Saturday');
    expect(content.dateLabel).toBe('December 12th');
  });

  it('uses UTC when no timezone is configured', () => {
    const content = buildEventFlyerContent(makeGameNight(), { timezone: '' }, 'Rebels', null);
    expect(content.weekday).toBe('Sunday');
    expect(content.dateLabel).toBe('December 13th');
  });

  it('adds QR targets only for the links the guild has configured', () => {
    const both = buildEventFlyerContent(
      makeGameNight(),
      { timezone: 'UTC', discordInviteUrl: 'https://discord.gg/rebels', facebookPageId: '123' },
      'Rebels',
      null,
    );
    expect(both.discordUrl).toBe('https://discord.gg/rebels');
    expect(both.facebookUrl).toBe('https://www.facebook.com/123');

    const none = buildEventFlyerContent(makeGameNight(), { timezone: 'UTC', discordInviteUrl: '', facebookPageId: '' }, 'Rebels', null);
    expect(none.discordUrl).toBeUndefined();
    expect(none.facebookUrl).toBeUndefined();
  });

  it('strips Discord mentions and markdown from printed text', () => {
    const content = buildEventFlyerContent(
      makeGameNight({ title: '**Big** Night', description: 'Hosted by <@123> @everyone' }),
      { timezone: 'UTC' },
      'Rebels',
      null,
    );
    expect(content.title).toBe('Big Night');
    expect(content.description).toBe('Hosted by');
  });

  it('uses the configured presenter name instead of the server name', () => {
    const content = buildEventFlyerContent(makeGameNight(), { timezone: 'UTC', flyerPresenterName: 'Rulebook Rebels' }, 'bot-test-server', null);
    expect(content.groupName).toBe('Rulebook Rebels');
  });

  it('falls back to the server name when no presenter name is set (or it is blank)', () => {
    expect(buildEventFlyerContent(makeGameNight(), { timezone: 'UTC' }, 'bot-test-server', null).groupName).toBe('bot-test-server');
    expect(buildEventFlyerContent(makeGameNight(), { timezone: 'UTC', flyerPresenterName: '  ' }, 'bot-test-server', null).groupName).toBe(
      'bot-test-server',
    );
  });

  it('falls back to "Game Night" for events without a title', () => {
    expect(buildEventFlyerContent(makeGameNight({ title: undefined }), { timezone: 'UTC' }, 'R', null).title).toBe('Game Night');
  });
});

describe('buildFlyerTree', () => {
  const labels = async (content: FlyerContent) => {
    const json = JSON.stringify(await buildFlyerTree(content));
    return { discord: json.includes('"Discord"'), facebook: json.includes('"Facebook"'), scan: json.includes('Scan to') };
  };

  it('shows both QR cards when both links are set', async () => {
    expect(await labels(makeContent())).toEqual({ discord: true, facebook: true, scan: true });
  });

  it('shows only the QR card whose link is set', async () => {
    expect(await labels(makeContent({ facebookUrl: undefined }))).toEqual({ discord: true, facebook: false, scan: true });
  });

  it('omits the QR row entirely when neither link is set', async () => {
    expect(await labels(makeContent({ discordUrl: undefined, facebookUrl: undefined }))).toEqual({
      discord: false,
      facebook: false,
      scan: false,
    });
  });

  it('truncates an over-long title', async () => {
    const json = JSON.stringify(await buildFlyerTree(makeContent({ title: 'T'.repeat(100) })));
    expect(json).toContain(`${'T'.repeat(TITLE_MAX_CHARS - 1)}…`);
    expect(json).not.toContain('T'.repeat(TITLE_MAX_CHARS));
  });
});

describe('renderFlyer', () => {
  it('renders a portrait PNG at the flyer size', async () => {
    const png = await renderFlyer(makeContent({ logo: { data: TINY_PNG, mimeType: 'image/png' } }));
    expect(detectLogoMimeType(png)).toBe('image/png');
    expect(pngSize(png)).toEqual({ width: FLYER_WIDTH, height: FLYER_HEIGHT });
  });

  it('renders worst-case long text without throwing', async () => {
    const png = await renderFlyer(
      makeContent({
        groupName: 'G'.repeat(80),
        title: 'T '.repeat(80),
        location: 'L '.repeat(120),
        description: 'D '.repeat(300),
      }),
    );
    expect(pngSize(png)).toEqual({ width: FLYER_WIDTH, height: FLYER_HEIGHT });
  });
});

describe('logo storage and generation', () => {
  let tmpDir: string;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-flyer-test-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    cwdSpy.mockRestore();
    vi.mocked(console.warn).mockRestore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('saves a PNG logo and loads it back', async () => {
    const saved = await saveFlyerLogo('guild-flyer', TINY_PNG);
    expect(saved.ok).toBe(true);
    const file = saved.ok ? saved.file : '';

    const logo = await loadFlyerLogo({ flyerLogoFile: file });
    expect(logo?.mimeType).toBe('image/png');
    expect(logo?.data.equals(TINY_PNG)).toBe(true);
  });

  it('rejects a file that is not a PNG or JPEG', async () => {
    const saved = await saveFlyerLogo('guild-flyer', Buffer.from('GIF89a not a png'));
    expect(saved).toEqual({ ok: false, error: expect.stringContaining('PNG or JPEG') });
  });

  it('rejects a logo over the size limit', async () => {
    const big = Buffer.concat([TINY_PNG, Buffer.alloc(MAX_LOGO_BYTES)]);
    expect((await saveFlyerLogo('guild-flyer', big)).ok).toBe(false);
  });

  it('removing a logo means it no longer loads', async () => {
    const saved = await saveFlyerLogo('guild-flyer', TINY_PNG);
    const file = saved.ok ? saved.file : '';
    await removeFlyerLogo(file);
    expect(await loadFlyerLogo({ flyerLogoFile: file })).toBeNull();
  });

  it('renders without a logo when the configured logo file is missing', async () => {
    expect(await loadFlyerLogo({ flyerLogoFile: 'flyer-logos/missing' })).toBeNull();
    expect(await loadFlyerLogo({})).toBeNull();
  });

  it('generateEventFlyer returns null when flyers are off', async () => {
    const config = await getGuildConfig('guild-flyer');
    expect(await generateEventFlyer(makeGameNight(), config, 'Rebels')).toBeNull();
  });

  it('generateEventFlyer renders a PNG when flyers are on', async () => {
    const config = { ...(await getGuildConfig('guild-flyer')), flyerEnabled: true };
    const png = await generateEventFlyer(makeGameNight(), config, 'Rebels');
    expect(png && pngSize(png)).toEqual({ width: FLYER_WIDTH, height: FLYER_HEIGHT });
  });
});
