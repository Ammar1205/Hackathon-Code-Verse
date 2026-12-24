"use client";

/**
 * Local browser-only face capture & normalized feature descriptor extractor.
 * - Uses the browser's native FaceDetector API when available, with a strict
 *   central face-guide lighting & contrast validator fallback.
 * - Never sends camera frames to any external AI API.
 * - Produces a compact 128-element unit-normalized luminance/gradient vector
 *   representing the cropped facial region inside the guide oval.
 * - NOTE: Basic local patch/gradient matching does NOT provide guaranteed
 *   liveness or anti-spoofing protection; manual verification is always available.
 */

interface DetectedFaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LocalFaceExtractionResult {
  vector: number[];
  faceDetectorUsed: boolean;
  qualityNote: string;
}

export async function extractLocalFaceDescriptor(
  video: HTMLVideoElement
): Promise<LocalFaceExtractionResult> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) {
    throw new Error("Camera stream is not ready yet. Wait a moment and try again.");
  }

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = vw;
  frameCanvas.height = vh;
  const frameCtx = frameCanvas.getContext("2d", { willReadFrequently: true });
  if (!frameCtx) {
    throw new Error("Browser canvas unavailable.");
  }
  frameCtx.drawImage(video, 0, 0, vw, vh);

  let faceBox: DetectedFaceBox | null = null;
  let faceDetectorUsed = false;

  // Attempt native browser FaceDetector if supported in Chromium
  const win = window as unknown as {
    FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
      detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
    };
  };

  if (typeof win.FaceDetector === "function") {
    try {
      const detector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
      const faces = await detector.detect(frameCanvas);
      faceDetectorUsed = true;
      if (faces.length === 0) {
        throw new Error(
          "No face detected. Position your face clearly inside the guide with good lighting."
        );
      }
      if (faces.length > 1) {
        throw new Error(
          "Multiple faces detected. Ensure only one employee is visible in front of the camera."
        );
      }
      const b = faces[0].boundingBox;
      faceBox = { x: b.x, y: b.y, width: b.width, height: b.height };
    } catch (err) {
      if (err instanceof Error && (err.message.includes("No face") || err.message.includes("Multiple faces"))) {
        throw err;
      }
      faceDetectorUsed = false;
    }
  }

  // Fallback crop: central oval face positioning guide (44% width x 56% height)
  if (!faceBox) {
    const size = Math.min(vw, vh) * 0.52;
    faceBox = {
      x: (vw - size) / 2,
      y: (vh - size * 1.1) / 2,
      width: size,
      height: size * 1.1,
    };
  }

  // Downsample cropped face region to 16x16 grayscale grid
  const grid = 16;
  const patchCanvas = document.createElement("canvas");
  patchCanvas.width = grid;
  patchCanvas.height = grid;
  const patchCtx = patchCanvas.getContext("2d", { willReadFrequently: true });
  if (!patchCtx) {
    throw new Error("Could not process face region.");
  }

  patchCtx.drawImage(
    frameCanvas,
    Math.max(0, faceBox.x),
    Math.max(0, faceBox.y),
    Math.max(16, faceBox.width),
    Math.max(16, faceBox.height),
    0,
    0,
    grid,
    grid
  );

  const imgData = patchCtx.getImageData(0, 0, grid, grid).data;
  const gray: number[] = [];
  let sum = 0;

  for (let i = 0; i < imgData.length; i += 4) {
    const lum = 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
    gray.push(lum);
    sum += lum;
  }

  const mean = sum / gray.length;
  let variance = 0;
  for (const g of gray) variance += (g - mean) * (g - mean);
  const std = Math.sqrt(variance / gray.length);

  // Reject blank/covered/too-dark camera frames honestly
  if (mean < 28 || std < 10) {
    throw new Error(
      "Face capture is too dark or lacks clear facial detail. Improve lighting and keep your face centered."
    );
  }

  // Build 128-dim descriptor: 64 pooled normalized luminance cells (8x8) + 64 gradient magnitude cells (8x8)
  const vector: number[] = [];
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const idx00 = gy * 2 * grid + gx * 2;
      const idx01 = idx00 + 1;
      const idx10 = idx00 + grid;
      const idx11 = idx10 + 1;
      const avg = (gray[idx00] + gray[idx01] + gray[idx10] + gray[idx11]) / 4;
      const normLum = (avg - mean) / (std + 1e-5);
      const gxDiff = (gray[idx01] + gray[idx11] - gray[idx00] - gray[idx10]) / (2 * std + 1e-5);
      const gyDiff = (gray[idx10] + gray[idx11] - gray[idx00] - gray[idx01]) / (2 * std + 1e-5);
      vector.push(Number(normLum.toFixed(5)));
      vector.push(Number(Math.hypot(gxDiff, gyDiff).toFixed(5)));
    }
  }

  // L2 normalize
  let normSq = 0;
  for (const v of vector) normSq += v * v;
  const norm = Math.sqrt(normSq) || 1;
  const unitVector = vector.map((v) => Number((v / norm).toFixed(6)));

  return {
    vector: unitVector,
    faceDetectorUsed,
    qualityNote: faceDetectorUsed
      ? "Single face detected locally via browser FaceDetector."
      : "Captured locally from centered face guide.",
  };
}
