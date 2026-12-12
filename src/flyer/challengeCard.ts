// Images for the Facebook "Guess the Board Game" challenge posts (see
// src/social/facebookChallenge.ts): a hint card and a reveal card, styled
// with the guild's flyer theme/logo. Pure functions of their input, like
// renderFlyer — nothing is stored; cards are rendered once when posted.
//
// Every card shows the "Powered by BGG" logo: the hints and the answer are BGG
// data, and BGG's terms require that attribution on public-facing content
// (see CLAUDE.md §4). The post captions also link boardgamegeek.com.
import { FlyerLogo, FlyerTheme } from './renderFlyer';
import { Child, El, dataUrl, div, fontSizeFor, img, readRepoAsset, renderToPng, text, truncateText } from './satoriKit';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const CLUE_MAX_CHARS = 220;
const TITLE_MAX_CHARS = 48;

let bggLogoCache: Buffer | null = null;
function bggLogo(): string {
  bggLogoCache ??= readRepoAsset('BGG', 'images', 'powered_by_BGG_01_SM.png');
  return dataUrl('image/png', bggLogoCache);
}

export interface ChallengeImage {
  data: Buffer;
  mimeType: 'image/png' | 'image/jpeg';
}

export interface HintCardContent {
  hintIndex: 1 | 2 | 3;
  clues: string[]; // hints revealed so far (cumulative), in order
  revealLabel: string; // e.g. "Saturday at 6 PM"
  logo: FlyerLogo | null;
  theme: FlyerTheme;
}

export interface RevealCardContent {
  title: string;
  boxArt: ChallengeImage | null;
  correctCount: number;
  logo: FlyerLogo | null;
  theme: FlyerTheme;
}

function card(theme: FlyerTheme, ...children: Child[]): El {
  return div(
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      flexDirection: 'column',
      alignItems: 'center',
      backgroundColor: theme.background,
      padding: '40px 64px 44px',
      fontFamily: 'Lato',
      color: theme.text,
    },
    ...children,
  );
}

function footer(...children: Child[]): El {
  return div(
    { flexDirection: 'column', alignItems: 'center', width: '100%', marginTop: 'auto' },
    ...children,
    img(bggLogo(), { width: 260, height: 84, objectFit: 'contain', marginTop: 18 }),
  );
}

export function correctGuessesLabel(count: number): string {
  if (count === 0) return 'Nobody has solved it yet';
  return count === 1 ? '1 correct guess so far' : `${count} correct guesses so far`;
}

export function buildHintCardTree(content: HintCardContent): El {
  const { theme } = content;
  const clues = content.clues.map((clue) => truncateText(clue, CLUE_MAX_CHARS));
  // More hints on the card → smaller type, so three long hints still fit.
  const clueSize = fontSizeFor(clues.join(' '), [[220, 40], [420, 34], [700, 30]]);

  const children: Child[] = [];
  if (content.logo) {
    children.push(img(dataUrl(content.logo.mimeType, content.logo.data), { width: 220, height: 200, objectFit: 'contain' }));
  }
  children.push(
    text({ fontFamily: 'Heading', fontSize: 84, color: '#000000', marginTop: 8, lineHeight: 1.05 }, 'Guess the Board Game'),
    text({ fontSize: 52, fontWeight: 700, color: theme.accent, marginTop: 6 }, `Hint ${content.hintIndex} of 3`),
    div(
      { flexDirection: 'column', width: '100%', flexGrow: 1, flexShrink: 1, minHeight: 0, overflow: 'hidden', justifyContent: 'center', padding: '20px 0' },
      ...clues.map((clue, i) =>
        div(
          { flexDirection: 'column', alignItems: 'center', marginTop: i === 0 ? 0 : 26 },
          text({ fontSize: 34, fontWeight: 900, color: theme.accent }, `Hint ${i + 1}`),
          text(
            { fontSize: clueSize, fontWeight: 700, color: theme.text, textAlign: 'center', lineHeight: 1.3, maxWidth: 940, marginTop: 4 },
            clue,
          ),
        ),
      ),
    ),
    footer(
      text({ fontSize: 48, fontWeight: 900, color: '#000000' }, 'Comment your guess below!'),
      text({ fontSize: 34, fontWeight: 700, color: theme.accent, marginTop: 8 }, `Answer revealed ${content.revealLabel}`),
    ),
  );
  return card(theme, ...children);
}

export function buildRevealCardTree(content: RevealCardContent): El {
  const { theme } = content;
  const title = truncateText(content.title, TITLE_MAX_CHARS);
  const solved =
    content.correctCount === 0
      ? 'Nobody guessed it this time!'
      : `${content.correctCount} correct guess${content.correctCount === 1 ? '' : 'es'}!`;

  const children: Child[] = [];
  if (content.logo) {
    children.push(img(dataUrl(content.logo.mimeType, content.logo.data), { width: 180, height: 160, objectFit: 'contain' }));
  }
  children.push(
    text({ fontSize: 54, fontWeight: 700, color: theme.accent, marginTop: 8 }, 'The answer was'),
    text(
      { fontFamily: 'Heading', fontSize: fontSizeFor(title, [[16, 92], [26, 70], [36, 56], [48, 46]]), color: '#000000', textAlign: 'center', lineHeight: 1.05, maxWidth: 960, marginTop: 4 },
      title,
    ),
    div(
      { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', flexGrow: 1, flexShrink: 1, minHeight: 0, overflow: 'hidden', padding: '20px 0' },
      ...(content.boxArt
        ? [
            div(
              { backgroundColor: '#ffffff', borderRadius: 20, padding: 14 },
              img(dataUrl(content.boxArt.mimeType, content.boxArt.data), { width: 520, height: 520, objectFit: 'contain' }),
            ),
          ]
        : []),
    ),
    footer(
      text({ fontSize: 50, fontWeight: 900, color: '#000000' }, solved),
      text({ fontSize: 34, fontWeight: 700, color: theme.accent, marginTop: 8 }, 'Want points and a leaderboard? Play on our Discord!'),
    ),
  );
  return card(theme, ...children);
}

export function renderHintCard(content: HintCardContent): Promise<Buffer> {
  return renderToPng(buildHintCardTree(content), CARD_WIDTH, CARD_HEIGHT);
}

export function renderRevealCard(content: RevealCardContent): Promise<Buffer> {
  return renderToPng(buildRevealCardTree(content), CARD_WIDTH, CARD_HEIGHT);
}
