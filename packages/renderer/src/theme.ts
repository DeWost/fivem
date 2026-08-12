/**
 * Kart teması ve kontrast invariantı — docs/06-gorsel-katman.md § 6.
 *
 * Vurgu rengi albüm kapağından türetilir; kapak ne olursa olsun metnin
 * okunabilir kalması gerekir. Bu yüzden kontrast bir tercih değil, **kontrol
 * edilen bir invariant**: 4.5:1 altına düşen renk otomatik düzeltilir.
 */

export type ThemeName = 'dark' | 'light';

export interface Theme {
  readonly name: ThemeName;
  readonly background: string;
  readonly foreground: string;
  readonly muted: string;
  readonly accent: string;
  readonly trackBar: string;
}

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const to = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

/** WCAG göreli parlaklık. */
export function relativeLuminance({ r, g, b }: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG kontrast oranı; 1 (aynı) ile 21 (siyah-beyaz) arasında. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

function mix(color: Rgb, target: Rgb, amount: number): Rgb {
  return {
    r: color.r + (target.r - color.r) * amount,
    g: color.g + (target.g - color.g) * amount,
    b: color.b + (target.b - color.b) * amount,
  };
}

/**
 * Vurgu rengini, verilen arka plana karşı en az `minRatio` kontrast sağlayana
 * kadar açar (koyu temada) veya koyultur (açık temada).
 *
 * Kapaktan gelen renk hiçbir zaman doğrudan kullanılmaz; her zaman bu
 * kapıdan geçer.
 */
export function ensureContrast(
  accentHex: string,
  backgroundHex: string,
  minRatio = 4.5,
): string {
  const background = hexToRgb(backgroundHex);
  // Koyu zeminde beyaza, açık zeminde siyaha doğru çekiyoruz.
  const target: Rgb =
    relativeLuminance(background) < 0.5 ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };

  let accent = hexToRgb(accentHex);
  for (let step = 0; step <= 20; step++) {
    if (contrastRatio(accent, background) >= minRatio) return rgbToHex(accent);
    accent = mix(accent, target, 0.05);
  }
  return rgbToHex(target);
}

const DARK: Theme = {
  name: 'dark',
  background: '#0e0e12',
  foreground: '#ffffff',
  muted: '#b6b6c2',
  accent: '#1db954',
  trackBar: '#3a3a44',
};

const LIGHT: Theme = {
  name: 'light',
  background: '#f7f7fa',
  foreground: '#101014',
  muted: '#5a5a68',
  accent: '#1db954',
  trackBar: '#d8d8e0',
};

/** Temayı, gerekiyorsa kapaktan gelen vurgu rengiyle birlikte üretir. */
export function buildTheme(name: ThemeName, accentFromArtwork?: string): Theme {
  const base = name === 'dark' ? DARK : LIGHT;
  if (accentFromArtwork === undefined) return base;
  return { ...base, accent: ensureContrast(accentFromArtwork, base.background) };
}
