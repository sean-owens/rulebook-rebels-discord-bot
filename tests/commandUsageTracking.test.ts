import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApplicationCommandOptionType, ChatInputCommandInteraction } from 'discord.js';

// Storage is mocked so each test controls when (or whether) the usage write
// finishes: the S3 write that hung in production is simulated by a promise
// that never settles.
const writeJson = vi.fn<(file: string, data: unknown) => Promise<void>>();
vi.mock('../src/utils/db', () => ({
  readJson: vi.fn(async (_file: string, fallback: unknown) => fallback),
  writeJson: (file: string, data: unknown) => writeJson(file, data),
}));

const executeHelp = vi.fn(async () => {});
vi.mock('../src/commands/help', () => ({ execute: () => executeHelp() }));

// Fresh module instances per test: trackCommandUsage queues writes in module
// state, and a test's never-settling write would otherwise block the next test.
let trackCommandUsage: typeof import('../src/utils/commandUsageStorage').trackCommandUsage;
let handleInteraction: typeof import('../src/events/interactionCreate').handleInteraction;

beforeEach(async () => {
  vi.resetModules();
  ({ trackCommandUsage } = await import('../src/utils/commandUsageStorage'));
  ({ handleInteraction } = await import('../src/events/interactionCreate'));
});

function slashCommand(commandName: string, guildId: string | null = 'guild-1'): ChatInputCommandInteraction {
  return {
    commandName,
    guildId,
    user: { tag: 'tester' },
    options: {
      data: [{ name: 'topic', type: ApplicationCommandOptionType.String, value: 'x' }],
    },
    isAutocomplete: () => false,
    isChatInputCommand: () => true,
    isButton: () => false,
    isStringSelectMenu: () => false,
    isRepliable: () => true,
  } as unknown as ChatInputCommandInteraction;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('trackCommandUsage', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    writeJson.mockReset();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('starts the usage write without the caller having to wait for it', async () => {
    writeJson.mockReturnValue(new Promise(() => {})); // never settles
    void trackCommandUsage(slashCommand('help'));

    await flush();
    expect(writeJson).toHaveBeenCalledWith('commandUsage.json', [
      expect.objectContaining({ guildId: 'guild-1', commandPath: 'help', totalCalls: 1, paramCounts: { topic: 1 } }),
    ]);
  });

  it('logs a failed write instead of throwing or leaving an unhandled rejection', async () => {
    writeJson.mockRejectedValue(new Error('S3 down'));
    await expect(trackCommandUsage(slashCommand('help'))).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith('[CommandUsage] Failed to record usage:', expect.any(Error));
  });

  it('keeps recording later commands after a write fails', async () => {
    writeJson.mockRejectedValueOnce(new Error('S3 down')).mockResolvedValue(undefined);
    void trackCommandUsage(slashCommand('help'));
    await trackCommandUsage(slashCommand('event'));
    expect(writeJson).toHaveBeenCalledTimes(2);
  });

  it('does nothing outside a guild', async () => {
    await trackCommandUsage(slashCommand('help', null));
    expect(writeJson).not.toHaveBeenCalled();
  });
});

describe('handleInteraction', () => {
  beforeEach(() => {
    writeJson.mockReset();
    executeHelp.mockClear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('runs the command even while the usage write is stuck', async () => {
    writeJson.mockReturnValue(new Promise(() => {})); // the 2026-12-14 S3 hang
    await handleInteraction(slashCommand('help'));
    expect(executeHelp).toHaveBeenCalledTimes(1);
  });
});
