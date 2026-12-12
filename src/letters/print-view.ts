import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../common/language';

const FONT_DIR = join(__dirname, '..', '..', 'assets', 'fonts');

/** Noto Sans Bengali (SIL Open Font License, see assets/fonts/OFL.txt), embedded so print needs no network. */
const FONT_FACES = [
  {
    file: 'noto-sans-bengali-bengali-400.woff2',
    range: 'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  { file: 'noto-sans-bengali-latin-400.woff2', range: 'U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122' },
];

let fontCss: string | undefined;

function embeddedFontCss(): string {
  fontCss ??= FONT_FACES.map(
    (face) =>
      `@font-face{font-family:'Noto Sans Bengali';font-style:normal;font-weight:400;` +
      `src:url(data:font/woff2;base64,${readFileSync(join(FONT_DIR, face.file)).toString('base64')}) format('woff2');` +
      `unicode-range:${face.range};}`,
  ).join('\n');
  return fontCss;
}

/** The print view allows nothing but its own inline styles and embedded fonts. */
export const PRINT_CONTENT_SECURITY_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

export interface PrintableLetter {
  language: Language;
  companyName: string;
  date: string;
  recipientName: string;
  subject: string;
  body: string;
}

const LABELS: Record<Language, { to: string }> = { en: { to: 'To' }, bn: { to: 'প্রাপক' } };

/** A self-contained, print-ready HTML page. Every value is escaped; nothing in the letter is run. */
export function renderPrintHtml(letter: PrintableLetter): string {
  const paragraphs = letter.body
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${letter.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(letter.subject)}</title>
<style>
${embeddedFontCss()}
body{font-family:'Noto Sans Bengali',sans-serif;line-height:1.7;color:#111;margin:0 auto;max-width:180mm;padding:12mm}
header{display:flex;justify-content:space-between;border-bottom:1px solid #999;margin-bottom:8mm}
h1{font-size:1.2rem}
@page{size:A4;margin:20mm}
@media print{body{padding:0;max-width:none}}
</style>
</head>
<body>
<article>
<header><strong>${escapeHtml(letter.companyName)}</strong><span>${escapeHtml(letter.date)}</span></header>
<p>${LABELS[letter.language].to}: ${escapeHtml(letter.recipientName)}</p>
<h1>${escapeHtml(letter.subject)}</h1>
${paragraphs}
</article>
</body>
</html>`;
}
