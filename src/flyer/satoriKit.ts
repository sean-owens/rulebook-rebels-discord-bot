// Shared building blocks for the bot's rendered images (event flyers, the
// Facebook challenge cards): satori lays out an HTML/CSS-like element tree
// into SVG, and resvg rasterises that SVG to PNG — no browser needed.
import fs from 'fs';
import path from 'path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import QRCode from 'qrcode';
import { BrandIcon } from './brandIcons';

// Fonts live in assets/fonts (SIL Open Font License, see the OFL-*.txt files
// there), resolved relative to this file so it works from both src/ (tests,
// ts-node) and dist/ (production) regardless of the process's cwd.
const REPO_ROOT = path.join(__dirname, '..', '..');
const FONT_DIR = path.join(REPO_ROOT, 'assets', 'fonts');

type SatoriFont = { name: string; data: Buffer; weight: 700 | 900; style: 'normal' };
let fontCache: SatoriFont[] | null = null;

// 'Lato' (700/900) for body text, 'Heading' (Alegreya Sans SC Black) for titles.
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

// Reads a file shipped in the repo (e.g. the BGG attribution logo) relative to
// the repo root, independent of cwd — same reasoning as FONT_DIR.
export function readRepoAsset(...segments: string[]): Buffer {
  return fs.readFileSync(path.join(REPO_ROOT, ...segments));
}

export type Style = Record<string, string | number>;
export interface El {
  type: string;
  props: { style?: Style; src?: string; children?: Child | Child[] };
}
export type Child = El | string;

// flexShrink: 0 by default so blocks keep their natural height; a layout
// opts a region into shrinking (and clipping) explicitly.
export function div(style: Style, ...children: Child[]): El {
  return { type: 'div', props: { style: { display: 'flex', flexShrink: 0, ...style }, children } };
}

export function text(style: Style, content: string): El {
  return { type: 'div', props: { style: { flexShrink: 0, ...style }, children: content } };
}

export function img(src: string, style: Style): El {
  return { type: 'img', props: { src, style: { flexShrink: 0, ...style } } };
}

export function dataUrl(mimeType: string, data: Buffer): string {
  return `data:${mimeType};base64,${data.toString('base64')}`;
}

// satori has no "shrink to fit", so long text is handled by picking a font size
// from its length and hard-capping what's left.
export function truncateText(value: string, maxChars: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length <= maxChars ? clean : `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

// tiers: [maxLength, fontSize] in ascending maxLength order; the last tier's
// size is used for anything longer.
export function fontSizeFor(value: string, tiers: [number, number][]): number {
  for (const [maxLength, size] of tiers) if (value.length <= maxLength) return size;
  return tiers[tiers.length - 1][1];
}

// A QR code framed in a platform's brand colour, with its logo and name above
// (used on event flyers and the Facebook challenge cards).
export async function brandQrCard(url: string, icon: BrandIcon, qrSize = 200): Promise<El> {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: qrSize * 2, errorCorrectionLevel: 'M' });
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#ffffff" d="${icon.path}"/></svg>`;
  return div(
    { flexDirection: 'column', alignItems: 'center', backgroundColor: icon.color, borderRadius: 24, padding: '14px 14px 16px' },
    div(
      { alignItems: 'center', marginBottom: 12 },
      img(dataUrl('image/svg+xml', Buffer.from(iconSvg)), { width: 44, height: 44, marginRight: 12 }),
      text({ fontSize: 36, fontWeight: 900, color: '#ffffff' }, icon.label),
    ),
    div({ backgroundColor: '#ffffff', borderRadius: 14, padding: 10 }, img(dataUrl('image/png', qr), { width: qrSize, height: qrSize })),
  );
}

export async function renderToPng(tree: El, width: number, height: number): Promise<Buffer> {
  // satori's types expect a React node; our plain element objects are the same
  // shape React.createElement produces.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width, height, fonts: loadFonts() });
  return Buffer.from(new Resvg(svg).render().asPng());
}
