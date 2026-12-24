import type { BrandingPalette } from "@/types";

export const DEFAULT_BRANDING: BrandingPalette = {
  useCustomTheme: false,
  logoUrl: null,
  primaryColor: "#159A80",
  primaryDarkColor: "#0D7865",
  secondaryColor: "#0F766E",
  softAccentColor: "#E8F6F2",
  extractedColors: [],
};

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number;
  s: number;
  l: number;
}

export function hexToRgb(hex: string): RGB {
  const cleaned = hex.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: h * 360, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;

  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Ensures a brand primary color stays rich, readable, and professional
 * for buttons, links, and active UI indicators.
 */
export function normalizeBrandPrimary(hex: string): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  const clampedL = Math.max(28, Math.min(46, hsl.l));
  const clampedS = Math.max(35, Math.min(78, hsl.s));
  return rgbToHex(hslToRgb({ h: hsl.h, s: clampedS, l: clampedL }));
}

export function deriveBrandTokens(primaryHex: string, secondaryHex?: string) {
  const primary = /^#[0-9A-Fa-f]{6}$/.test(primaryHex)
    ? primaryHex.toUpperCase()
    : DEFAULT_BRANDING.primaryColor;

  const hsl = rgbToHsl(hexToRgb(primary));
  const secondaryHsl =
    secondaryHex && /^#[0-9A-Fa-f]{6}$/.test(secondaryHex)
      ? rgbToHsl(hexToRgb(secondaryHex))
      : { h: (hsl.h + 18) % 360, s: Math.max(30, hsl.s - 8), l: Math.max(24, hsl.l - 6) };

  const primaryDark = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(82, hsl.s + 4), l: Math.max(20, hsl.l - 9) })
  );

  const primaryLight = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(72, hsl.s), l: Math.min(62, Math.max(48, hsl.l + 14)) })
  );

  const softAccentLight = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(55, Math.max(28, hsl.s * 0.7)), l: 94 })
  );

  const softAccentDark = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(45, Math.max(22, hsl.s * 0.65)), l: 17 })
  );

  const borderTintLight = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(42, Math.max(18, hsl.s * 0.5)), l: 83 })
  );

  const borderTintDark = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(40, Math.max(18, hsl.s * 0.5)), l: 27 })
  );

  const secondary = rgbToHex(hslToRgb(secondaryHsl));

  // Readable foreground on primary button
  const whiteContrast = contrastRatio(primary, "#FFFFFF");
  const primaryForeground = whiteContrast >= 3.8 ? "#FFFFFF" : "#0B1615";

  // Accessible primary text on light & dark surfaces
  const primaryTextLight = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(78, hsl.s + 4), l: Math.min(34, hsl.l) })
  );
  const primaryTextDark = rgbToHex(
    hslToRgb({ h: hsl.h, s: Math.min(72, Math.max(45, hsl.s)), l: 64 })
  );

  return {
    primary,
    primaryDark,
    primaryLight,
    secondary,
    primaryForeground,
    softAccentLight,
    softAccentDark,
    borderTintLight,
    borderTintDark,
    primaryTextLight,
    primaryTextDark,
  };
}

export function buildBrandingCssVars(
  branding: BrandingPalette | null | undefined,
  isDark: boolean
): Record<string, string> {
  const effective =
    branding && branding.useCustomTheme ? branding : DEFAULT_BRANDING;
  const tokens = deriveBrandTokens(
    effective.primaryColor,
    effective.secondaryColor
  );

  return {
    "--brand-primary": isDark ? tokens.primaryLight : tokens.primary,
    "--brand-primary-hover": isDark ? tokens.primary : tokens.primaryDark,
    "--brand-primary-fg": isDark ? "#071412" : tokens.primaryForeground,
    "--brand-secondary": tokens.secondary,
    "--brand-soft": isDark ? tokens.softAccentDark : tokens.softAccentLight,
    "--brand-border": isDark ? tokens.borderTintDark : tokens.borderTintLight,
    "--brand-text": isDark ? tokens.primaryTextDark : tokens.primaryTextLight,
  };
}
