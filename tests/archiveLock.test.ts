import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DiscordAPIError, PermissionFlagsBits, RESTJSONErrorCodes } from 'discord.js';

const mockUpsertGameNight = vi.fn();
vi.mock('../src/utils/storage', () => ({
  loadGameNights: vi.fn(async () => []),
  upsertGameNight: (...args: unknown[]) => mockUpsertGameNight(...args),
}));
vi.mock('../src/utils/config', () => ({ getGuildConfig: vi.fn(async () => ({})) }));
vi.mock('../src/utils/gameNightTags', () => ({
  ensureGameNightTags: vi.fn(),
  resolvedGameNightTag: vi.fn(),
}));

import { buildLockOverwrite, lockEventChannel } from '../src/utils/archive';

const EVERYONE = { id: 'everyone-role' };

type Overwrite = Record<string, boolean>;

// Mirrors discord.js's PermissionOverwriteManager: create replaces a target's
// overwrite, edit merges into it. `overwrites` is the channel's resulting state.
function makeFixture(opts: {
  botHasAddReactions: boolean;
  overwriteRejects?: unknown;
  existing?: Record<string, Overwrite>;
}) {
  const overwrites = new Map<string, Overwrite>(Object.entries(opts.existing ?? {}));
  const apply = (merge: boolean) =>
    vi.fn(async (target: { id: string }, options: Overwrite) => {
      if (opts.overwriteRejects) throw opts.overwriteRejects;
      overwrites.set(target.id, merge ? { ...overwrites.get(target.id), ...options } : { ...options });
    });
  const send = vi.fn(async () => {});
  const channel = {
    permissionOverwrites: { create: apply(false), edit: apply(true) },
    send,
    permissionsFor: vi.fn(() => ({
      has: (flag: bigint) => (flag === PermissionFlagsBits.AddReactions ? opts.botHasAddReactions : true),
    })),
  };
  const guild = {
    roles: { everyone: EVERYONE },
    members: { fetchMe: vi.fn(async () => ({ id: 'bot' })) },
  };
  const client = {
    guilds: { fetch: vi.fn(async () => guild) },
    channels: { fetch: vi.fn(async () => channel) },
  } as any;
  return { client, overwrites, send, channel };
}

function makeGameNight(overrides: Record<string, unknown> = {}) {
  return { id: 'gn1', guildId: 'g1', eventChannelId: 'c1', archived: true, locked: false, ...overrides } as any;
}

describe('buildLockOverwrite', () => {
  it('denies sending and reactions when the bot can deny reactions', () => {
    expect(buildLockOverwrite(true)).toEqual({ SendMessages: false, AddReactions: false });
  });

  it('only denies sending when the bot lacks Add Reactions (Discord would reject the edit)', () => {
    expect(buildLockOverwrite(false)).toEqual({ SendMessages: false });
  });

  it('never touches ViewChannel, so a private channel does not become visible', () => {
    expect(buildLockOverwrite(true)).not.toHaveProperty('ViewChannel');
    expect(buildLockOverwrite(false)).not.toHaveProperty('ViewChannel');
  });
});

describe('lockEventChannel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('locks the channel, posts the notice, and marks the game night locked', async () => {
    const { client, overwrites, send } = makeFixture({ botHasAddReactions: true });
    const gn = makeGameNight();

    await lockEventChannel(client, gn);

    expect(overwrites.get(EVERYONE.id)).toEqual({ SendMessages: false, AddReactions: false });
    expect(send).toHaveBeenCalledWith('*This channel is now read-only.*');
    expect(gn.locked).toBe(true);
    expect(mockUpsertGameNight).toHaveBeenCalledWith(gn);
  });

  // Regression: the lock used to replace @everyone's overwrite outright, which
  // dropped a private (RSVP-only) channel's ViewChannel deny and exposed it.
  it('keeps a private channel private: the existing @everyone deny survives the lock', async () => {
    const { client, overwrites } = makeFixture({
      botHasAddReactions: true,
      existing: { [EVERYONE.id]: { ViewChannel: false } },
    });

    await lockEventChannel(client, makeGameNight());

    expect(overwrites.get(EVERYONE.id)).toEqual({ ViewChannel: false, SendMessages: false, AddReactions: false });
  });

  it('still locks (without the reaction block) when the bot lacks Add Reactions, and logs why — issue #118', async () => {
    const { client, overwrites } = makeFixture({ botHasAddReactions: false });
    const gn = makeGameNight();

    await lockEventChannel(client, gn);

    expect(overwrites.get(EVERYONE.id)).toEqual({ SendMessages: false });
    expect(gn.locked).toBe(true);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Add Reactions'));
  });

  it('does not mark the channel locked when Discord rejects the overwrite', async () => {
    const { client, send } = makeFixture({ botHasAddReactions: true, overwriteRejects: new Error('Missing Permissions') });
    const gn = makeGameNight();

    await lockEventChannel(client, gn);

    expect(gn.locked).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(mockUpsertGameNight).not.toHaveBeenCalled();
  });

  it("explains the archive category fix when Discord says the bot is missing permissions", async () => {
    const missingPermissions = new DiscordAPIError(
      { code: RESTJSONErrorCodes.MissingPermissions, message: 'Missing Permissions' },
      RESTJSONErrorCodes.MissingPermissions,
      403,
      'PUT',
      '/channels/c1/permissions/everyone-role',
      {},
    );
    const { client } = makeFixture({ botHasAddReactions: true, overwriteRejects: missingPermissions });

    await lockEventChannel(client, makeGameNight());

    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('archive category'));
  });

  it('does nothing for an already-locked game night or one with no event channel', async () => {
    const { client, overwrites } = makeFixture({ botHasAddReactions: true });

    await lockEventChannel(client, makeGameNight({ locked: true }));
    await lockEventChannel(client, makeGameNight({ eventChannelId: undefined }));

    expect(overwrites.size).toBe(0);
  });
});
