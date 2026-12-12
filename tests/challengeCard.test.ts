import { describe, it, expect } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  CHALLENGE_PALETTE,
  HintCardContent,
  buildHintCardTree,
  buildRevealCardTree,
  correctGuessesLabel,
  renderHintCard,
  renderRevealCard,
} from '../src/flyer/challengeCard';

const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });
const json = (tree: unknown) => JSON.stringify(tree);

const hint = (overrides: Partial<HintCardContent> = {}): HintCardContent => ({
  hintIndex: 1,
  clues: ['first clue'],
  upcoming: [
    { index: 2, unlockLabel: 'Wednesday at 8 AM' },
    { index: 3, unlockLabel: 'Friday at 8 AM' },
  ],
  revealLabel: 'Saturday at 6 PM',
  logo: null,
  ...overrides,
});

describe('hint card', () => {
  it('shows the stage, every hint so far, how to play, and when the answer comes', async () => {
    const tree = json(await buildHintCardTree(hint({ hintIndex: 2, clues: ['first clue', 'second clue'], upcoming: [] })));
    expect(tree).toContain('GUESS THE');
    expect(tree).toContain('Board Game');
    expect(tree).toContain('HINT 2 OF 3');
    expect(tree).toContain('first clue');
    expect(tree).toContain('second clue');
    expect(tree).toContain('Comment your guess below!');
    expect(tree).toContain('Answer revealed Saturday at 6 PM');
  });

  it('shows hints still to come as locked, with when they unlock', async () => {
    const tree = json(await buildHintCardTree(hint()));
    expect(tree).toContain('unlocks Wednesday at 8 AM');
    expect(tree).toContain('unlocks Friday at 8 AM');
  });

  it('uses its own palette, not the event flyer colours', async () => {
    expect(json(await buildHintCardTree(hint()))).toContain(CHALLENGE_PALETTE.background);
  });

  it('adds a Discord QR code only when an invite is configured', async () => {
    expect(json(await buildHintCardTree(hint({ discordUrl: 'https://discord.gg/rebels' })))).toContain('Scan to play for points');
    expect(json(await buildHintCardTree(hint()))).not.toContain('Scan to play for points');
  });

  it('carries the Powered by BGG logo (required on public BGG data)', async () => {
    expect(json(await buildHintCardTree(hint()))).toContain('data:image/png;base64,');
  });

  it('renders at full size, even with three very long hints and a QR code', async () => {
    const png = await renderHintCard(
      hint({ hintIndex: 3, clues: ['L '.repeat(200), 'M '.repeat(200), 'N '.repeat(200)], upcoming: [], discordUrl: 'https://discord.gg/rebels' }),
    );
    expect(pngSize(png)).toEqual({ width: CARD_WIDTH, height: CARD_HEIGHT });
  });
});

describe('reveal card', () => {
  const reveal = (overrides = {}) => ({
    title: 'Catan',
    dateLabel: 'December 12, 2026',
    boxArt: null,
    correctCount: 3,
    logo: null,
    ...overrides,
  });

  it('names the answer and the count', async () => {
    const tree = json(await buildRevealCardTree(reveal()));
    expect(tree).toContain('THE ANSWER WAS');
    expect(tree).toContain('Catan');
    expect(tree).toContain('3 correct guesses!');
    expect(tree).toContain('Revealed December 12, 2026');
  });

  it('handles nobody (or one person) guessing it', async () => {
    expect(json(await buildRevealCardTree(reveal({ correctCount: 0 })))).toContain('Nobody guessed it this time!');
    expect(json(await buildRevealCardTree(reveal({ correctCount: 1 })))).toContain('1 correct guess!');
  });

  it('renders at full size without box art', async () => {
    expect(pngSize(await renderRevealCard(reveal({ discordUrl: 'https://discord.gg/rebels' })))).toEqual({
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
    });
  });
});

describe('correctGuessesLabel', () => {
  it('reads naturally for 0, 1, and many', () => {
    expect(correctGuessesLabel(0)).toBe('Nobody has solved it yet');
    expect(correctGuessesLabel(1)).toBe('1 correct guess so far');
    expect(correctGuessesLabel(4)).toBe('4 correct guesses so far');
  });
});
