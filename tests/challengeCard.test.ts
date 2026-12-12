import { describe, it, expect } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  buildHintCardTree,
  buildRevealCardTree,
  correctGuessesLabel,
  renderHintCard,
  renderRevealCard,
} from '../src/flyer/challengeCard';
import { DEFAULT_FLYER_THEME } from '../src/flyer/renderFlyer';

const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });
const json = (tree: unknown) => JSON.stringify(tree);

const hint = (hintIndex: 1 | 2 | 3, clues: string[]) => ({
  hintIndex,
  clues,
  revealLabel: 'Saturday at 6 PM',
  logo: null,
  theme: DEFAULT_FLYER_THEME,
});

describe('hint card', () => {
  it('shows the stage, every hint so far, how to play, and when the answer comes', () => {
    const tree = json(buildHintCardTree(hint(2, ['first clue', 'second clue'])));
    expect(tree).toContain('Guess the Board Game');
    expect(tree).toContain('Hint 2 of 3');
    expect(tree).toContain('first clue');
    expect(tree).toContain('second clue');
    expect(tree).toContain('Comment your guess below!');
    expect(tree).toContain('Answer revealed Saturday at 6 PM');
  });

  it('carries the Powered by BGG logo (required on public BGG data)', () => {
    expect(json(buildHintCardTree(hint(1, ['x'])))).toContain('data:image/png;base64,');
  });

  it('renders at full size, even with three very long hints', async () => {
    const png = await renderHintCard(hint(3, ['L '.repeat(200), 'M '.repeat(200), 'N '.repeat(200)]));
    expect(pngSize(png)).toEqual({ width: CARD_WIDTH, height: CARD_HEIGHT });
  });
});

describe('reveal card', () => {
  const reveal = (overrides = {}) => ({
    title: 'Catan',
    boxArt: null,
    correctCount: 3,
    logo: null,
    theme: DEFAULT_FLYER_THEME,
    ...overrides,
  });

  it('names the answer and the count, and points to Discord', () => {
    const tree = json(buildRevealCardTree(reveal()));
    expect(tree).toContain('The answer was');
    expect(tree).toContain('Catan');
    expect(tree).toContain('3 correct guesses!');
    expect(tree).toContain('Play on our Discord');
  });

  it('handles nobody guessing it', () => {
    expect(json(buildRevealCardTree(reveal({ correctCount: 0 })))).toContain('Nobody guessed it this time!');
    expect(json(buildRevealCardTree(reveal({ correctCount: 1 })))).toContain('1 correct guess!');
  });

  it('renders at full size without box art', async () => {
    expect(pngSize(await renderRevealCard(reveal()))).toEqual({ width: CARD_WIDTH, height: CARD_HEIGHT });
  });
});

describe('correctGuessesLabel', () => {
  it('reads naturally for 0, 1, and many', () => {
    expect(correctGuessesLabel(0)).toBe('Nobody has solved it yet');
    expect(correctGuessesLabel(1)).toBe('1 correct guess so far');
    expect(correctGuessesLabel(4)).toBe('4 correct guesses so far');
  });
});
