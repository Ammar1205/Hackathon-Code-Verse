/**
 * Deployment-compatible logo storage utility.
 * Validates image uploads and stores optimized data URLs in MongoDB
 * so logo uploads work identically in local development and serverless deployments
 * without relying on ephemeral container filesystems.
 */

export const MAX_LOGO_BYTES = 1_500_000; // 1.5 MB raw limit
export const ALLOWED_LOGO_MIME = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

export function isValidLogoUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  if (value.startsWith("data:image/")) {
    const match = value.match(/^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml));base64,/);
    if (!match) return false;
    // Roughly check base64 byte length (~4/3 of binary)
    const approxBytes = Math.ceil((value.length * 3) / 4);
    return approxBytes <= MAX_LOGO_BYTES * 1.5;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Client-side helper to convert an uploaded image File into an optimized
 * data URL (resizing large raster images to max 320px to keep MongoDB lean).
 */
export async function processLogoFileToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_LOGO_MIME.includes(file.type as (typeof ALLOWED_LOGO_MIME)[number])) {
    throw new Error("Please upload a PNG, JPG, WebP, or SVG image.");
  }
  if (file.size > MAX_LOGO_BYTES) {
    throw new Error("Logo file must be smaller than 1.5 MB.");
  }

  // Keep SVG as base64 data URI directly
  if (file.type === "image/svg+xml") {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed to read SVG file."));
      reader.readAsDataURL(file);
    });
  }

  // Downscale raster images to max 320x320 while preserving transparency
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 320;
        let width = img.naturalWidth || maxDim;
        let height = img.naturalHeight || maxDim;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png", 0.92));
      };
      img.onerror = () => reject(new Error("Could not decode the uploaded image."));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Failed to read logo file."));
    reader.readAsDataURL(file);
  });
}
