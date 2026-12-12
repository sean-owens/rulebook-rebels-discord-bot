import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Resvg } from '@resvg/resvg-js';
import { handleFlyerConfig, handleFlyerPreview } from '../src/commands/flyerConfig';
import { getGuildConfig, updateGuildConfig } from '../src/utils/config';
import { loadFlyerLogo, MAX_LOGO_BYTES } from '../src/flyer/eventFlyer';

const GUILD = 'guild-flyer-config';
const TINY_PNG = Buffer.from(
  new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>').render().asPng(),
);

type Options = Record<string, string | boolean | { url: string; size: number } | null>;

function makeInteraction(options: Options = {}) {
  return {
    guildId: GUILD,
    guild: { name: 'Rulebook Rebels' },
    options: {
      getString: (name: string) => (options[name] as string | undefined) ?? null,
      getBoolean: (name: string) => (options[name] as boolean | undefined) ?? null,
      getAttachment: (name: string) => (options[name] as { url: string; size: number } | undefined) ?? null,
    },
    reply: vi.fn(async () => {}),
    deferReply: vi.fn(async () => {}),
    editReply: vi.fn(async () => {}),
  } as any;
}

// Ephemeral text from whichever of reply/editReply the handler used.
function replyText(interaction: ReturnType<typeof makeInteraction>): string {
  const call = interaction.reply.mock.calls[0]?.[0] ?? interaction.editReply.mock.calls[0]?.[0];
  return typeof call === 'string' ? call : call.content;
}

describe('/admin flyer', () => {
  let tmpDir: string;
  let cwdSpy: ReturnType<typeof vi.spyOn>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-flyer-config-test-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
    fetchMock = vi.fn(async () => new Response(TINY_PNG));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cwdSpy.mockRestore();
    vi.unstubAllGlobals();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('config', () => {
    it('shows the current settings when no options are given', async () => {
      const interaction = makeInteraction();
      await handleFlyerConfig(interaction);

      const text = replyText(interaction);
      expect(text).toContain('**Event flyers:**');
      expect(text).toContain('Generate flyers for new events: No');
      expect(text).toContain('*none — flyers show no logo*');
      expect(text).toContain('#5b9aa6 *(default)*');
    });

    it('turns flyers on and saves colours, lower-cased', async () => {
      const interaction = makeInteraction({ enabled: true, background_color: '#112233', text_color: '#ABCDEF' });
      await handleFlyerConfig(interaction);

      const config = await getGuildConfig(GUILD);
      expect(config.flyerEnabled).toBe(true);
      expect(config.flyerBackgroundColor).toBe('#112233');
      expect(config.flyerTextColor).toBe('#abcdef');
      expect(replyText(interaction)).toContain('**Event flyers updated:**');
    });

    it('shows the server name as the presenter until one is set', async () => {
      const interaction = makeInteraction();
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain('Presenter line: "Rulebook Rebels presents" *(server name');
    });

    it('saves a presenter name, stripping Discord markup', async () => {
      const interaction = makeInteraction({ presenter_name: '  **The Rebels** ' });
      await handleFlyerConfig(interaction);

      expect((await getGuildConfig(GUILD)).flyerPresenterName).toBe('The Rebels');
      expect(replyText(interaction)).toContain('Presenter line: "The Rebels presents"');
    });

    it('"default" goes back to the server name', async () => {
      await updateGuildConfig(GUILD, { flyerPresenterName: 'The Rebels' });
      await handleFlyerConfig(makeInteraction({ presenter_name: 'Default' }));

      expect((await getGuildConfig(GUILD)).flyerPresenterName).toBe('');
    });

    it('rejects a presenter name too long to fit, without saving anything', async () => {
      const interaction = makeInteraction({ enabled: true, presenter_name: 'x'.repeat(33) });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain('1–32 characters');
      const config = await getGuildConfig(GUILD);
      expect(config.flyerPresenterName).toBeUndefined();
      expect(config.flyerEnabled).toBeUndefined();
    });

    it('rejects a presenter name that is only Discord markup', async () => {
      const interaction = makeInteraction({ presenter_name: '<@123456>' });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain('1–32 characters');
    });

    it('"default" resets a colour', async () => {
      await updateGuildConfig(GUILD, { flyerAccentColor: '#123456' });
      await handleFlyerConfig(makeInteraction({ accent_color: 'default' }));

      expect((await getGuildConfig(GUILD)).flyerAccentColor).toBe('');
    });

    it('rejects an invalid colour without saving anything', async () => {
      const interaction = makeInteraction({ enabled: true, background_color: 'teal' });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain("isn't a colour");
      expect((await getGuildConfig(GUILD)).flyerEnabled).toBeUndefined();
    });

    it('downloads and stores an uploaded logo', async () => {
      await handleFlyerConfig(makeInteraction({ logo: { url: 'https://cdn.discordapp.com/logo.png', size: TINY_PNG.length } }));

      const config = await getGuildConfig(GUILD);
      expect(fetchMock).toHaveBeenCalledWith('https://cdn.discordapp.com/logo.png');
      expect(config.flyerLogoFile).toBeTruthy();
      expect((await loadFlyerLogo(config))?.data.equals(TINY_PNG)).toBe(true);
    });

    it('rejects a logo that is not a PNG or JPEG', async () => {
      fetchMock.mockResolvedValueOnce(new Response('GIF89a'));
      const interaction = makeInteraction({ logo: { url: 'https://cdn.discordapp.com/logo.gif', size: 6 } });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain('PNG or JPEG');
      expect((await getGuildConfig(GUILD)).flyerLogoFile).toBeUndefined();
    });

    it('rejects an oversized logo before downloading it', async () => {
      const interaction = makeInteraction({ logo: { url: 'https://cdn.discordapp.com/big.png', size: MAX_LOGO_BYTES + 1 } });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain('over 4 MB');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('reports a failed download without saving', async () => {
      fetchMock.mockResolvedValueOnce(new Response('nope', { status: 404 }));
      vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
      const interaction = makeInteraction({ logo: { url: 'https://cdn.discordapp.com/gone.png', size: 10 } });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain("Couldn't download");
      expect((await getGuildConfig(GUILD)).flyerLogoFile).toBeUndefined();
    });

    it('remove_logo deletes the stored logo', async () => {
      await handleFlyerConfig(makeInteraction({ logo: { url: 'https://cdn.discordapp.com/logo.png', size: TINY_PNG.length } }));
      const file = (await getGuildConfig(GUILD)).flyerLogoFile!;

      await handleFlyerConfig(makeInteraction({ remove_logo: true }));

      expect((await getGuildConfig(GUILD)).flyerLogoFile).toBe('');
      expect(await loadFlyerLogo({ flyerLogoFile: file })).toBeNull();
    });

    it('refuses logo and remove_logo together', async () => {
      const interaction = makeInteraction({ logo: { url: 'https://cdn.discordapp.com/logo.png', size: 10 }, remove_logo: true });
      await handleFlyerConfig(interaction);

      expect(replyText(interaction)).toContain('not both');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('preview', () => {
    it('replies with a rendered flyer image, noting when flyers are off', async () => {
      const interaction = makeInteraction();
      await handleFlyerPreview(interaction);

      const reply = interaction.editReply.mock.calls[0][0];
      expect(reply.files).toHaveLength(1);
      expect(reply.content).toContain('a sample event');
      expect(reply.content).toContain('currently **off**');
    });

    it('previews the next upcoming event when there is one', async () => {
      const { upsertGameNight } = await import('../src/utils/storage');
      await upsertGameNight({
        id: 'gn-next',
        title: 'Spring Meetup',
        date: '',
        time: '11:00 AM – 8:00 PM',
        location: 'Clubhouse',
        link: '',
        description: '',
        messageId: '',
        channelId: '',
        guildId: GUILD,
        discordEventId: null,
        eventChannelId: null,
        startTimeISO: new Date(Date.now() + 86_400_000).toISOString(),
        endTimeISO: null,
        rsvps: { yes: [], maybe: [], no: [] },
        createdBy: 'host-1',
        cancelled: false,
        archived: false,
        createdAt: new Date().toISOString(),
      });
      await updateGuildConfig(GUILD, { flyerEnabled: true });

      const interaction = makeInteraction();
      await handleFlyerPreview(interaction);

      const reply = interaction.editReply.mock.calls[0][0];
      expect(reply.content).toContain('**Spring Meetup**');
      expect(reply.content).not.toContain('currently **off**');
    });
  });
});
