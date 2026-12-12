// Images for the Facebook "Guess the Board Game" challenge posts (see
// src/social/facebookChallenge.ts): a hint card and a reveal card. Pure
// functions of their input, like renderFlyer — cards are rendered once when
// posted and never stored.
//
// Deliberately NOT in the guild's flyer colours: a fixed dark "game show"
// palette (navy + gold, a "?" mystery tile, hint panels) makes the challenge
// instantly distinguishable from event flyers in the Facebook feed, and keeps
// text readable whatever colours the flyer uses. Only the guild's logo is
// shared with the flyer.
//
// Every card shows the "Powered by BGG" logo: the hints and the answer are BGG
// data, and BGG's terms require that attribution on public-facing content
// (see CLAUDE.md §4). The post captions also link boardgamegeek.com.
import { DISCORD_ICON } from './brandIcons';
import { FlyerLogo } from './renderFlyer';
import {
  Child,
  El,
  brandQrCard,
  dataUrl,
  div,
  fontSizeFor,
  img,
  readRepoAsset,
  renderToPng,
  text,
  truncateText,
} from './satoriKit';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const CLUE_MAX_CHARS = 220;
const TITLE_MAX_CHARS = 48;

export const CHALLENGE_PALETTE = {
  background: '#171a33',
  panel: '#262b55',
  gold: '#ffc24b',
  text: '#f4f1ea',
  muted: '#9aa0c8',
  ink: '#171a33', // text on gold
};
const P = CHALLENGE_PALETTE;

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
  // Hints not revealed yet, with when they unlock (e.g. "Wednesday at 8 AM").
  upcoming: { index: 2 | 3; unlockLabel: string }[];
  revealLabel: string; // e.g. "Saturday at 6 PM"
  logo: FlyerLogo | null;
  discordUrl?: string;
}

export interface RevealCardContent {
  title: string;
  // When this reveal was posted, e.g. "December 12, 2026" — reveal posts are
  // kept on the Page as a record, so each one says which challenge it was.
  dateLabel: string;
  boxArt: ChallengeImage | null;
  correctCount: number;
  logo: FlyerLogo | null;
  discordUrl?: string;
}

export function correctGuessesLabel(count: number): string {
  if (count === 0) return 'Nobody has solved it yet';
  return count === 1 ? '1 correct guess so far' : `${count} correct guesses so far`;
}

function card(...children: Child[]): El {
  return div(
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      flexDirection: 'column',
      backgroundColor: P.background,
      padding: '48px 56px 44px',
      fontFamily: 'Lato',
      color: P.text,
    },
    ...children,
  );
}

// Logo (if any) + "GUESS THE / BOARD GAME" + a tilted gold "?" tile.
function header(logo: FlyerLogo | null): El {
  return div(
    { alignItems: 'center', width: '100%' },
    ...(logo ? [img(dataUrl(logo.mimeType, logo.data), { width: 150, height: 136, objectFit: 'contain', marginRight: 24 })] : []),
    div(
      { flexDirection: 'column', flexGrow: 1 },
      text({ fontSize: 38, fontWeight: 900, color: P.gold, letterSpacing: 8 }, 'GUESS THE'),
      text({ fontFamily: 'Heading', fontSize: 104, color: P.text, lineHeight: 0.95 }, 'Board Game'),
    ),
    div(
      {
        width: 150,
        height: 150,
        backgroundColor: P.gold,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        transform: 'rotate(8deg)',
      },
      text({ fontFamily: 'Heading', fontSize: 132, color: P.ink, lineHeight: 1 }, '?'),
    ),
  );
}

// "HINT 2 OF 3" chip + three progress pips.
function progress(hintIndex: 1 | 2 | 3): El {
  const pip = (filled: boolean) =>
    div({
      width: 26,
      height: 26,
      borderRadius: 13,
      marginLeft: 12,
      backgroundColor: filled ? P.gold : 'transparent',
      border: `4px solid ${P.gold}`,
    });
  return div(
    { alignItems: 'center', marginTop: 34 },
    div(
      { border: `3px solid ${P.gold}`, borderRadius: 40, padding: '8px 26px', marginRight: 10 },
      text({ fontSize: 34, fontWeight: 900, color: P.gold, letterSpacing: 4 }, `HINT ${hintIndex} OF 3`),
    ),
    ...[1, 2, 3].map((i) => pip(i <= hintIndex)),
  );
}

function hintPanel(index: number, clue: string, clueSize: number): El {
  return div(
    { flexDirection: 'column', backgroundColor: P.panel, borderRadius: 22, padding: '20px 28px', marginTop: 18, borderLeft: `10px solid ${P.gold}` },
    text({ fontSize: 26, fontWeight: 900, color: P.gold, letterSpacing: 4 }, `HINT ${index}`),
    text({ fontSize: clueSize, fontWeight: 700, color: P.text, lineHeight: 1.3, marginTop: 6 }, clue),
  );
}

function lockedPanel(index: number, unlockLabel: string): El {
  return div(
    { alignItems: 'center', borderRadius: 22, padding: '20px 28px', marginTop: 18, border: `3px dashed ${P.muted}` },
    text({ fontSize: 28, fontWeight: 900, color: P.muted, letterSpacing: 4 }, `HINT ${index}`),
    text({ fontSize: 28, fontWeight: 700, color: P.muted, marginLeft: 16 }, `unlocks ${unlockLabel}`),
  );
}

// Call to action + "Powered by BGG" on the left, Discord QR on the right.
async function footer(headline: string, subline: string, discordUrl?: string): Promise<El> {
  return div(
    { alignItems: 'flex-end', justifyContent: 'space-between', width: '100%', marginTop: 'auto' },
    div(
      { flexDirection: 'column', flexShrink: 1, paddingRight: 24 },
      text({ fontSize: 50, fontWeight: 900, color: P.gold, lineHeight: 1.1 }, headline),
      text({ fontSize: 32, fontWeight: 700, color: P.text, marginTop: 10, lineHeight: 1.25 }, subline),
      // The BGG logo's dark lettering needs a light backing on navy.
      div(
        { backgroundColor: '#ffffff', borderRadius: 14, padding: '8px 16px', marginTop: 22, alignSelf: 'flex-start' },
        img(bggLogo(), { width: 220, height: 70, objectFit: 'contain' }),
      ),
    ),
    ...(discordUrl
      ? [
          div(
            { flexDirection: 'column', alignItems: 'center' },
            await brandQrCard(discordUrl, DISCORD_ICON, 170),
            text({ fontSize: 24, fontWeight: 700, color: P.muted, marginTop: 10 }, 'Scan to play for points'),
          ),
        ]
      : []),
  );
}

export async function buildHintCardTree(content: HintCardContent): Promise<El> {
  const clues = content.clues.map((clue) => truncateText(clue, CLUE_MAX_CHARS));
  // More hints on the card → smaller type, so three long hints still fit.
  const clueSize = fontSizeFor(clues.join(' '), [[200, 40], [400, 34], [700, 29]]);

  return card(
    header(content.logo),
    progress(content.hintIndex),
    div(
      { flexDirection: 'column', width: '100%', flexGrow: 1, flexShrink: 1, minHeight: 0, overflow: 'hidden', paddingTop: 10, paddingBottom: 24 },
      ...clues.map((clue, i) => hintPanel(i + 1, clue, clueSize)),
      ...content.upcoming.map((u) => lockedPanel(u.index, u.unlockLabel)),
    ),
    await footer('Comment your guess below!', `Answer revealed ${content.revealLabel}`, content.discordUrl),
  );
}

export async function buildRevealCardTree(content: RevealCardContent): Promise<El> {
  const title = truncateText(content.title, TITLE_MAX_CHARS);
  const solved =
    content.correctCount === 0
      ? 'Nobody guessed it this time!'
      : `${content.correctCount} correct guess${content.correctCount === 1 ? '' : 'es'}!`;

  return card(
    header(content.logo),
    div(
      { alignItems: 'center', marginTop: 34 },
      div(
        { backgroundColor: P.gold, borderRadius: 40, padding: '8px 26px' },
        text({ fontSize: 34, fontWeight: 900, color: P.ink, letterSpacing: 4 }, 'THE ANSWER WAS'),
      ),
    ),
    text(
      { fontFamily: 'Heading', fontSize: fontSizeFor(title, [[14, 104], [22, 80], [34, 60], [48, 48]]), color: P.text, lineHeight: 1.05, marginTop: 18 },
      title,
    ),
    text({ fontSize: 30, fontWeight: 700, color: P.muted, marginTop: 8 }, `Revealed ${content.dateLabel}`),
    div(
      { alignItems: 'center', justifyContent: 'center', width: '100%', flexGrow: 1, flexShrink: 1, minHeight: 0, overflow: 'hidden', padding: '20px 0' },
      ...(content.boxArt
        ? [
            div(
              { backgroundColor: '#ffffff', borderRadius: 22, padding: 14, transform: 'rotate(-2deg)' },
              img(dataUrl(content.boxArt.mimeType, content.boxArt.data), { width: 460, height: 460, objectFit: 'contain' }),
            ),
          ]
        : []),
    ),
    await footer(solved, 'Thanks for playing — a new mystery game is coming soon!', content.discordUrl),
  );
}

export async function renderHintCard(content: HintCardContent): Promise<Buffer> {
  return renderToPng(await buildHintCardTree(content), CARD_WIDTH, CARD_HEIGHT);
}

export async function renderRevealCard(content: RevealCardContent): Promise<Buffer> {
  return renderToPng(await buildRevealCardTree(content), CARD_WIDTH, CARD_HEIGHT);
}
