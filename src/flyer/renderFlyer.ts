// Renders an event flyer to PNG without a browser: satori lays out an
// HTML/CSS-like element tree into SVG, and resvg rasterises that SVG. Pure
// function of its input (no Discord/Facebook/storage access) so it can be
// previewed, tested, and regenerated on demand — flyers are never stored, just
// re-rendered from the event's current details.
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { BrandIcon, DISCORD_ICON, FACEBOOK_ICON } from './brandIcons';

// 4:5 portrait — the largest aspect Facebook shows uncropped in the feed.
export const FLYER_WIDTH = 1080;
export const FLYER_HEIGHT = 1350;

export interface FlyerTheme {
  background: string;
  accent: string; // headings ("presents", "Located at", the time)
  text: string; // body text
}

export const DEFAULT_FLYER_THEME: FlyerTheme = {
  background: '#5b9aa6',
  accent: '#e8d5b5',
  text: '#1d2a2f',
};

export interface FlyerLogo {
  data: Buffer;
  mimeType: 'image/png' | 'image/jpeg';
}

export interface FlyerContent {
  groupName: string;
  title: string;
  weekday: string; // "Saturday"
  dateLabel: string; // "January 30th"
  timeLabel: string; // "11:00 AM – 8:00 PM"
  location: string;
  description: string;
  logo: FlyerLogo | null;
  discordUrl?: string;
  facebookUrl?: string;
  theme: FlyerTheme;
}

// Fonts live in assets/fonts (SIL Open Font License, see the OFL-*.txt files
// there), resolved relative to this file so it works from both src/ (tests,
// ts-node) and dist/ (production) regardless of the process's cwd.
const FONT_DIR = path.join(__dirname, '..', '..', 'assets', 'fonts');
type SatoriFont = { name: string; data: Buffer; weight: 700 | 900; style: 'normal' };
let fontCache: SatoriFont[] | null = null;

function loadFonts(): SatoriFont[] {
  if (!fontCache) {
    const font = (name: string, file: string, weight: 700 | 900): SatoriFont => ({
      name,
      data: fs.readFileSync(path.join(FONT_DIR, file)),
      weight,
      style: 'normal',
    });
    fontCache = [
      font('Lato', 'Lato-Bold.ttf', 700),
      font('Lato', 'Lato-Black.ttf', 900),
      font('Heading', 'AlegreyaSansSC-Black.ttf', 900),
    ];
  }
  return fontCache;
}

// ── Text fitting ──────────────────────────────────────────────────────────────
// satori has no "shrink to fit", so long text is handled by picking a font size
// from its length and hard-capping what's left. Tuned against the fonts above.

export function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= maxChars ? clean : `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

// tiers: [maxLength, fontSize] in ascending maxLength order; the last tier's
// size is used for anything longer.
export function fontSizeFor(text: string, tiers: [number, number][]): number {
  for (const [maxLength, size] of tiers) if (text.length <= maxLength) return size;
  return tiers[tiers.length - 1][1];
}

export const TITLE_MAX_CHARS = 44;
export const LOCATION_MAX_CHARS = 90;
export const DESCRIPTION_MAX_CHARS = 200;
const GROUP_NAME_MAX_CHARS = 32;

// ── Element tree helpers ──────────────────────────────────────────────────────

type Style = Record<string, string | number>;
interface El {
  type: string;
  props: { style?: Style; src?: string; children?: Child | Child[] };
}
type Child = El | string;

// flexShrink: 0 by default so blocks keep their natural height; only the body
// region is allowed to shrink (and clips) if content runs long.
function div(style: Style, ...children: Child[]): El {
  return { type: 'div', props: { style: { display: 'flex', flexShrink: 0, ...style }, children } };
}

function text(style: Style, content: string): El {
  return { type: 'div', props: { style: { flexShrink: 0, ...style }, children: content } };
}

function img(src: string, style: Style): El {
  return { type: 'img', props: { src, style: { flexShrink: 0, ...style } } };
}

function dataUrl(mimeType: string, data: Buffer): string {
  return `data:${mimeType};base64,${data.toString('base64')}`;
}

async function qrCard(url: string, icon: BrandIcon): Promise<El> {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: 400, errorCorrectionLevel: 'M' });
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#ffffff" d="${icon.path}"/></svg>`;
  return div(
    { flexDirection: 'column', alignItems: 'center', backgroundColor: icon.color, borderRadius: 24, padding: '14px 14px 16px' },
    div(
      { alignItems: 'center', marginBottom: 12 },
      img(dataUrl('image/svg+xml', Buffer.from(iconSvg)), { width: 44, height: 44, marginRight: 12 }),
      text({ fontSize: 36, fontWeight: 900, color: '#ffffff' }, icon.label),
    ),
    div({ backgroundColor: '#ffffff', borderRadius: 14, padding: 10 }, img(dataUrl('image/png', qr), { width: 200, height: 200 })),
  );
}

export async function buildFlyerTree(content: FlyerContent): Promise<El> {
  const { theme } = content;
  const title = truncateText(content.title, TITLE_MAX_CHARS);
  const groupName = truncateText(content.groupName, GROUP_NAME_MAX_CHARS);
  const location = truncateText(content.location, LOCATION_MAX_CHARS);
  const description = truncateText(content.description, DESCRIPTION_MAX_CHARS);

  const qrCards: El[] = [];
  if (content.discordUrl) qrCards.push(await qrCard(content.discordUrl, DISCORD_ICON));
  if (content.facebookUrl) qrCards.push(await qrCard(content.facebookUrl, FACEBOOK_ICON));

  const children: El[] = [];
  if (content.logo) {
    children.push(img(dataUrl(content.logo.mimeType, content.logo.data), { width: 300, height: 270, objectFit: 'contain' }));
  }
  if (groupName) {
    children.push(text({ fontSize: fontSizeFor(groupName, [[18, 60], [26, 50], [32, 42]]), fontWeight: 700, color: theme.accent, marginTop: 6 }, `${groupName} presents`));
  }
  children.push(
    text(
      { fontFamily: 'Heading', fontSize: fontSizeFor(title, [[18, 96], [24, 72], [32, 56], [44, 44]]), color: '#000000', lineHeight: 1.05, marginTop: 4, textAlign: 'center', maxWidth: 968 },
      title,
    ),
    div(
      { width: '100%', marginTop: 26 },
      div(
        { flexDirection: 'column', alignItems: 'center', flex: 1 },
        text({ fontSize: 54, fontWeight: 700, color: theme.accent }, content.weekday),
        text({ fontFamily: 'Heading', fontSize: 58, color: '#000000', marginTop: 8 }, content.dateLabel),
      ),
      div(
        { flexDirection: 'column', alignItems: 'center', flex: 1 },
        text({ fontSize: 54, fontWeight: 700, color: theme.accent }, 'Located at'),
        text(
          { fontSize: fontSizeFor(location, [[60, 34], [90, 28]]), fontWeight: 700, color: theme.text, marginTop: 6, textAlign: 'center', lineHeight: 1.35, maxWidth: 460 },
          location,
        ),
      ),
    ),
  );

  // Fills the space between the header and the QR codes, centring the time and
  // description in it. It's also the only region allowed to shrink: if
  // everything above runs long, the description gets clipped rather than
  // pushing the QR codes off the flyer.
  const body = div(
    {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 0,
      overflow: 'hidden',
      padding: '20px 0',
    },
    text({ fontSize: 60, fontWeight: 700, color: theme.accent }, content.timeLabel),
  );
  if (description) {
    (body.props.children as Child[]).push(
      text(
        { fontSize: fontSizeFor(description, [[100, 38], [160, 32], [200, 28]]), fontWeight: 700, color: theme.text, textAlign: 'center', marginTop: 22, lineHeight: 1.25, maxWidth: 920 },
        description,
      ),
    );
  }
  children.push(body);

  if (qrCards.length > 0) {
    const scanText = div(
      { flexDirection: 'column', alignItems: 'center', fontSize: 42, fontWeight: 900, color: theme.text, textAlign: 'center', lineHeight: 1.2 },
      text({}, 'Scan to'),
      text({}, 'join us!'),
    );
    // One card: card + text side by side, centred. Two: card, text, card.
    const row = qrCards.length === 2 ? [qrCards[0], scanText, qrCards[1]] : [qrCards[0], div({ width: 60 }), scanText];
    children.push(div({ width: '100%', alignItems: 'center', justifyContent: qrCards.length === 2 ? 'space-between' : 'center', marginTop: 'auto' }, ...row));
  }

  return div(
    {
      width: FLYER_WIDTH,
      height: FLYER_HEIGHT,
      flexDirection: 'column',
      alignItems: 'center',
      backgroundColor: theme.background,
      padding: '36px 56px 44px',
      fontFamily: 'Lato',
      color: theme.text,
    },
    ...children,
  );
}

export async function renderFlyer(content: FlyerContent): Promise<Buffer> {
  const tree = await buildFlyerTree(content);
  // satori's types expect a React node; our plain element objects are the same
  // shape React.createElement produces.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], {
    width: FLYER_WIDTH,
    height: FLYER_HEIGHT,
    fonts: loadFonts(),
  });
  return Buffer.from(new Resvg(svg).render().asPng());
}
