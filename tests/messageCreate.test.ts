import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetGuildConfig = vi.fn();
vi.mock('../src/utils/config', () => ({
  getGuildConfig: (...args: unknown[]) => mockGetGuildConfig(...args),
}));

const mockGetActiveChallenge = vi.fn();
vi.mock('../src/utils/boardGameChallengeStorage', () => ({
  getActiveChallenge: (...args: unknown[]) => mockGetActiveChallenge(...args),
}));

const mockJudge = vi.fn();
const mockAward = vi.fn();
vi.mock('../src/utils/boardGameChallenge', () => ({
  judgeChallengeGuess: (...args: unknown[]) => mockJudge(...args),
  awardCorrectGuess: (...args: unknown[]) => mockAward(...args),
}));

import { closeGuessAnnouncement, handleMessageCreate } from '../src/events/messageCreate';

function makeMessage(overrides: Record<string, unknown> = {}) {
  return {
    author: { bot: false, id: 'user-1', send: vi.fn(async () => {}) },
    guildId: 'guild-1',
    channelId: 'channel-1',
    channel: { send: vi.fn(async () => {}) },
    client: { user: { id: 'bot-1' } },
    content: 'Catan',
    react: vi.fn(async () => {}),
    reply: vi.fn(async () => {}),
    delete: vi.fn(async () => {}),
    ...overrides,
  } as any;
}

const CHALLENGE = {
  id: 'guild-1-2026-08-24',
  guildId: 'guild-1',
  title: 'Catan',
  bggId: '13',
  hintsPostedCount: 1,
  correctGuesses: [] as { userId: string }[],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockGetGuildConfig.mockResolvedValue({ boardGameChallengeChannelId: 'channel-1' });
  mockGetActiveChallenge.mockResolvedValue(CHALLENGE);
});

describe('handleMessageCreate', () => {
  it('ignores messages from bots', async () => {
    await handleMessageCreate(makeMessage({ author: { bot: true, id: 'bot-1', send: vi.fn() } }));
    expect(mockGetGuildConfig).not.toHaveBeenCalled();
  });

  it('ignores DMs (no guildId)', async () => {
    await handleMessageCreate(makeMessage({ guildId: null }));
    expect(mockGetGuildConfig).not.toHaveBeenCalled();
  });

  it('ignores messages outside the configured channel', async () => {
    const message = makeMessage({ channelId: 'other-channel' });
    await handleMessageCreate(message);
    expect(mockGetActiveChallenge).not.toHaveBeenCalled();
    expect(message.react).not.toHaveBeenCalled();
  });

  it('does nothing when no challenge is active', async () => {
    mockGetActiveChallenge.mockResolvedValue(undefined);
    const message = makeMessage();
    await handleMessageCreate(message);
    expect(message.react).not.toHaveBeenCalled();
  });

  it('does nothing before the first hint has posted', async () => {
    mockGetActiveChallenge.mockResolvedValue({ ...CHALLENGE, hintsPostedCount: 0 });
    const message = makeMessage();
    await handleMessageCreate(message);
    expect(message.react).not.toHaveBeenCalled();
  });

  it('ignores a user who already scored this challenge', async () => {
    mockGetActiveChallenge.mockResolvedValue({
      ...CHALLENGE,
      correctGuesses: [{ userId: 'user-1' }],
    });
    const message = makeMessage();
    await handleMessageCreate(message);
    expect(mockJudge).not.toHaveBeenCalled();
    expect(message.react).not.toHaveBeenCalled();
  });

  it('reacts with a cross on an incorrect guess and leaves the message', async () => {
    mockJudge.mockReturnValue({ verdict: 'wrong' });
    const message = makeMessage({ content: 'Wrong Game' });

    await handleMessageCreate(message);

    expect(mockJudge).toHaveBeenCalledWith('Wrong Game', CHALLENGE);
    expect(message.react).toHaveBeenCalledWith('❌');
    expect(message.delete).not.toHaveBeenCalled();
    expect(mockAward).not.toHaveBeenCalled();
  });

  describe('close guesses', () => {
    it('deletes a close guess and posts an answer-free "getting close" note, without scoring', async () => {
      mockJudge.mockReturnValue({ verdict: 'close' });
      const message = makeMessage({ content: 'Pandemic' });

      await handleMessageCreate(message);

      expect(message.delete).toHaveBeenCalled();
      expect(message.channel.send).toHaveBeenCalledWith(closeGuessAnnouncement('user-1'));
      expect(message.channel.send.mock.calls[0][0]).not.toContain('Pandemic');
      expect(message.react).not.toHaveBeenCalled();
      expect(mockAward).not.toHaveBeenCalled();
    });

    it('posts nothing when the close guess cannot be deleted, so it is never flagged in the open', async () => {
      mockJudge.mockReturnValue({ verdict: 'close' });
      const message = makeMessage({
        content: 'Pandemic',
        delete: vi.fn(async () => {
          throw new Error('Missing Permissions');
        }),
      });

      await handleMessageCreate(message);

      expect(message.channel.send).not.toHaveBeenCalled();
      expect(mockAward).not.toHaveBeenCalled();
    });
  });

  it('awards the guess and deletes the message on a correct guess', async () => {
    mockJudge.mockReturnValue({ verdict: 'correct' });
    mockAward.mockResolvedValue({ points: 100, totalPoints: 250 });
    const message = makeMessage({ content: 'Catan' });

    await handleMessageCreate(message);

    expect(mockAward).toHaveBeenCalledWith(message.client, 'guild-1', CHALLENGE, 'user-1', message.channel);
    expect(message.delete).toHaveBeenCalled();
    expect(message.react).not.toHaveBeenCalled();
  });

  it('does not delete the message when awardCorrectGuess reports an already-scored race', async () => {
    mockJudge.mockReturnValue({ verdict: 'correct' });
    mockAward.mockResolvedValue(undefined);
    const message = makeMessage({ content: 'Catan' });

    await handleMessageCreate(message);

    expect(message.delete).not.toHaveBeenCalled();
  });

  describe('ambiguous guesses', () => {
    it('sends a "which did you mean?" dropdown instead of scoring', async () => {
      mockJudge.mockReturnValue({
        verdict: 'ambiguous',
        candidates: [
          { id: '13', name: 'Catan', year: 1995, isExpansion: false, rank: 1 },
          { id: '14', name: 'Catan: Seafarers', year: 1997, isExpansion: false, rank: 2 },
        ],
      });
      const message = makeMessage({ content: 'Catan' });

      await handleMessageCreate(message);

      expect(message.reply).toHaveBeenCalledTimes(1);
      const payload = message.reply.mock.calls[0][0];
      expect(payload.components).toHaveLength(1);
      const menu = payload.components[0].toJSON().components[0];
      expect(menu.custom_id).toBe(`bgchallenge_disambig_${CHALLENGE.id}_user-1`);
      expect(menu.options.map((o: any) => o.value)).toEqual(['13', '14']);
      expect(mockAward).not.toHaveBeenCalled();
      expect(message.react).not.toHaveBeenCalled();
    });

  });
});
