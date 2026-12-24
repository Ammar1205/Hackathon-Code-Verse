"use client";

import {
  deriveBrandTokens,
  normalizeBrandPrimary,
  rgbToHex,
  rgbToHsl,
} from "@/config/theme";

export interface ExtractedPaletteResult {
  extractedColors: string[];
  primaryColor: string;
  primaryDarkColor: string;
  secondaryColor: string;
  softAccentColor: string;
}

/**
 * Extracts dominant brand colors from a logo (data URL or same-origin URL)
 * using HTML5 Canvas pixel quantization, filtering out pure white, pure black,
 * and low-saturation grays so the generated palette stays usable and readable.
 */
export async function extractPaletteFromLogo(
  imageSrc: string
): Promise<ExtractedPaletteResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unable to analyze logo image."));
    el.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  const size = 96;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context unavailable.");
  }

  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);

  const { data } = ctx.getImageData(0, 0, size, size);

  // Quantize into 24x24x24 buckets and weight by saturation & frequency
  const buckets = new Map<
    string,
    { r: number; g: number; b: number; count: number; score: number }
  >();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 140) continue; // ignore transparent pixels

    const hsl = rgbToHsl({ r, g, b });
    // Skip near-white, near-black, and pure neutral grays
    if (hsl.l > 92 || hsl.l < 8) continue;
    if (hsl.s < 14) continue;

    const qr = Math.round(r / 20) * 20;
    const qg = Math.round(g / 20) * 20;
    const qb = Math.round(b / 20) * 20;
    const key = `${qr},${qg},${qb}`;

    // Favor vibrant, mid-lightness brand colors
    const saturationWeight = 0.6 + (hsl.s / 100) * 1.4;
    const lightnessWeight = 1 - Math.abs(hsl.l - 48) / 60;
    const weight = Math.max(0.2, saturationWeight * lightnessWeight);

    const existing = buckets.get(key);
    if (existing) {
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.count += 1;
      existing.score += weight;
    } else {
      buckets.set(key, { r, g, b, count: 1, score: weight });
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.score - a.score);

  // Pick up to 5 distinct colors separated in RGB distance
  const distinctHexes: string[] = [];
  const distinctRgb: Array<{ r: number; g: number; b: number }> = [];

  for (const bucket of sorted) {
    const avg = {
      r: Math.round(bucket.r / bucket.count),
      g: Math.round(bucket.g / bucket.count),
      b: Math.round(bucket.b / bucket.count),
    };
    const isTooClose = distinctRgb.some((prev) => {
      const dr = prev.r - avg.r;
      const dg = prev.g - avg.g;
      const db = prev.b - avg.b;
      return Math.sqrt(dr * dr + dg * dg + db * db) < 48;
    });
    if (!isTooClose) {
      distinctRgb.push(avg);
      distinctHexes.push(rgbToHex(avg));
      if (distinctHexes.length >= 5) break;
    }
  }

  // Fallback if logo was strictly monochrome
  const rawPrimary = distinctHexes[0] ?? "#159A80";
  const normalizedPrimary = normalizeBrandPrimary(rawPrimary);
  const rawSecondary = distinctHexes[1];
  const tokens = deriveBrandTokens(normalizedPrimary, rawSecondary);

  return {
    extractedColors:
      distinctHexes.length > 0 ? distinctHexes : [tokens.primary, tokens.secondary],
    primaryColor: tokens.primary,
    primaryDarkColor: tokens.primaryDark,
    secondaryColor: tokens.secondary,
    softAccentColor: tokens.softAccentLight,
  };
}
