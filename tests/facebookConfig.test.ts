import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

vi.mock('../src/social/facebookClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/social/facebookClient')>()),
  fetchPageName: vi.fn(async () => 'Rulebook Rebels'),
}));

import { fetchPageName, FacebookApiError } from '../src/social/facebookClient';
import {
  formatFacebookConfig,
  handleFacebookConfig,
  handleFacebookTest,
  isValidInviteUrl,
} from '../src/commands/facebookConfig';
import { getGuildConfig, updateGuildConfig } from '../src/utils/config';

const PAGE_ID = '1234567890';
const TOKEN_ENV = `FACEBOOK_PAGE_TOKEN_${PAGE_ID}`;

function makeInteraction(options: Record<string, string | boolean | null> = {}) {
  return {
    guildId: 'guild-fb',
    options: {
      getString: (name: string) => (options[name] as string | undefined) ?? null,
      getBoolean: (name: string) => (options[name] as boolean | undefined) ?? null,
    },
    reply: vi.fn(async () => {}),
    deferReply: vi.fn(async () => {}),
    editReply: vi.fn(async () => {}),
  } as any;
}

function replyContent(interaction: ReturnType<typeof makeInteraction>): string {
  return interaction.reply.mock.calls[0][0].content;
}

describe('facebook admin config', () => {
  let tmpDir: string;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-facebook-config-test-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
    vi.mocked(fetchPageName).mockClear();
  });

  afterEach(() => {
    cwdSpy.mockRestore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env[TOKEN_ENV];
  });

  describe('isValidInviteUrl', () => {
    it('accepts https links and rejects anything else', () => {
      expect(isValidInviteUrl('https://discord.gg/abc123')).toBe(true);
      expect(isValidInviteUrl('http://discord.gg/abc123')).toBe(false);
      expect(isValidInviteUrl('discord.gg/abc123')).toBe(false);
    });
  });

  describe('formatFacebookConfig', () => {
    it('shows "not connected" when no Page is set', () => {
      expect(formatFacebookConfig({}, {})).toContain('Page: *not connected*');
    });

    it('names the env var to set when the token is missing', () => {
      const text = formatFacebookConfig({ facebookPageId: PAGE_ID }, {});
      expect(text).toContain('⚠️ no access token');
      expect(text).toContain(TOKEN_ENV);
    });

    it('confirms when the token is present without ever showing it', () => {
      const text = formatFacebookConfig({ facebookPageId: PAGE_ID }, { [TOKEN_ENV]: 'super-secret' });
      expect(text).toContain('✅ access token found');
      expect(text).not.toContain('super-secret');
    });
  });

  describe('handleFacebookConfig', () => {
    it('shows current settings when no options are given, without saving anything', async () => {
      const interaction = makeInteraction();
      await handleFacebookConfig(interaction);

      expect(replyContent(interaction)).toContain('**Facebook posting:**');
      expect(replyContent(interaction)).toContain('not connected');
    });

    it('saves the Page ID, default, and invite link', async () => {
      const interaction = makeInteraction({
        page_id: ` ${PAGE_ID} `,
        post_by_default: true,
        discord_invite: 'https://discord.gg/rebels',
      });
      await handleFacebookConfig(interaction);

      const config = await getGuildConfig('guild-fb');
      expect(config.facebookPageId).toBe(PAGE_ID);
      expect(config.facebookPostByDefault).toBe(true);
      expect(config.discordInviteUrl).toBe('https://discord.gg/rebels');
      expect(replyContent(interaction)).toContain('**Facebook posting updated:**');
    });

    it('rejects a non-numeric Page ID without saving', async () => {
      const interaction = makeInteraction({ page_id: 'RulebookRebels' });
      await handleFacebookConfig(interaction);

      expect(replyContent(interaction)).toContain("doesn't look like a Facebook Page ID");
      expect((await getGuildConfig('guild-fb')).facebookPageId).toBeUndefined();
    });

    it('rejects a non-https invite link without saving any other option', async () => {
      const interaction = makeInteraction({ page_id: PAGE_ID, discord_invite: 'discord.gg/rebels' });
      await handleFacebookConfig(interaction);

      expect(replyContent(interaction)).toContain("isn't a valid https link");
      expect((await getGuildConfig('guild-fb')).facebookPageId).toBeUndefined();
    });

    it('"none" disconnects the Page and clears the invite link', async () => {
      await updateGuildConfig('guild-fb', { facebookPageId: PAGE_ID, discordInviteUrl: 'https://discord.gg/rebels' });

      await handleFacebookConfig(makeInteraction({ page_id: 'none', discord_invite: 'NONE' }));

      const config = await getGuildConfig('guild-fb');
      expect(config.facebookPageId).toBe('');
      expect(config.discordInviteUrl).toBe('');
    });
  });

  describe('handleFacebookTest', () => {
    it('asks for a Page first when none is configured', async () => {
      const interaction = makeInteraction();
      await handleFacebookTest(interaction);

      expect(replyContent(interaction)).toContain("isn't connected yet");
      expect(fetchPageName).not.toHaveBeenCalled();
    });

    it('names the missing env var when the token is not set', async () => {
      await updateGuildConfig('guild-fb', { facebookPageId: PAGE_ID });
      const interaction = makeInteraction();
      await handleFacebookTest(interaction);

      expect(replyContent(interaction)).toContain(TOKEN_ENV);
      expect(fetchPageName).not.toHaveBeenCalled();
    });

    it('reports the Page name when the token works', async () => {
      await updateGuildConfig('guild-fb', { facebookPageId: PAGE_ID });
      process.env[TOKEN_ENV] = 'tok';
      const interaction = makeInteraction();
      await handleFacebookTest(interaction);

      expect(fetchPageName).toHaveBeenCalledWith(PAGE_ID, 'tok');
      expect(interaction.editReply).toHaveBeenCalledWith(expect.stringContaining('**Rulebook Rebels**'));
    });

    it('reports the Graph API reason when the check fails', async () => {
      await updateGuildConfig('guild-fb', { facebookPageId: PAGE_ID });
      process.env[TOKEN_ENV] = 'tok';
      vi.mocked(fetchPageName).mockRejectedValueOnce(new FacebookApiError('token expired', 190));
      const interaction = makeInteraction();
      await handleFacebookTest(interaction);

      expect(interaction.editReply).toHaveBeenCalledWith(expect.stringContaining('token expired'));
    });
  });
});
