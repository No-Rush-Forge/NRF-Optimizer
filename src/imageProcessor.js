import heic2any from "heic2any";

export const SUPPORTED_INPUT_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/bmp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
];

export const OUTPUT_FORMATS = [
  { label: "WEBP (Recommended)", mime: "image/webp", ext: "webp" },
  { label: "AVIF (Next-Gen Compression)", mime: "image/avif", ext: "avif" },
  { label: "JPEG (Photographic)", mime: "image/jpeg", ext: "jpg" },
  { label: "PNG (Lossless / Transparency)", mime: "image/png", ext: "png" },
  { label: "BMP (Uncompressed)", mime: "image/bmp", ext: "bmp" },
];

export const MIME_TO_EXT = {
  "image/webp": "webp",
  "image/avif": "avif",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/bmp": "bmp",
};

export const SIZE_LIMIT_PRESETS = [
  { label: "No Limit", value: "none", bytes: null },
  { label: "< 500 KB", value: "0.5", bytes: 500 * 1024 },
  { label: "< 1 MB", value: "1", bytes: 1 * 1024 * 1024 },
  { label: "< 2 MB", value: "2", bytes: 2 * 1024 * 1024 },
  { label: "< 5 MB", value: "5", bytes: 5 * 1024 * 1024 },
  { label: "Custom (MB)", value: "custom", bytes: null },
];

/**
 * Normalizes input files (including polyfilling HEIC/HEIF via heic2any).
 */
export async function normalizeImageSource(file) {
  const isHeic =
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    file.name.toLowerCase().endsWith(".heic") ||
    file.name.toLowerCase().endsWith(".heif");

  if (isHeic) {
    const convertedBlob = await heic2any({
      blob: file,
      toType: "image/png",
      quality: 1,
    });
    return Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
  }
  return file;
}

/**
 * Calculates target bounding dimensions while preserving aspect ratio (never upscales).
 */
export function calculateAspectRatioFit(
  srcWidth,
  srcHeight,
  maxWidth,
  maxHeight,
) {
  if (!maxWidth && !maxHeight) {
    return { width: srcWidth, height: srcHeight };
  }
  const targetMaxW = maxWidth || srcWidth;
  const targetMaxH = maxHeight || srcHeight;

  const ratio = Math.min(targetMaxW / srcWidth, targetMaxH / srcHeight, 1);
  return {
    width: Math.max(1, Math.round(srcWidth * ratio)),
    height: Math.max(1, Math.round(srcHeight * ratio)),
  };
}

/**
 * Loads a Blob or File into an HTMLImageElement safely.
 */
export function loadImageElement(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image into memory: " + (err?.message || "unknown error")));
    };
    img.src = url;
  });
}

/**
 * Encodes a canvas into a Blob at the specified mime and quality.
 */
async function encodeCanvas(canvas, useOffscreen, outputMime, quality) {
  const effectiveQuality =
    outputMime === "image/png" || outputMime === "image/bmp"
      ? undefined
      : quality;
  if (useOffscreen) {
    return canvas.convertToBlob({
      type: outputMime,
      quality: effectiveQuality,
    });
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Canvas toBlob conversion failed."));
      },
      outputMime,
      effectiveQuality,
    );
  });
}

/**
 * Draws an image onto a canvas with either 'stretch-free fit', 'cover' (aspect-preserving crop),
 * or 'contain' (aspect-preserving pad) without ever distorting proportions.
 */
function drawImageToCanvas(
  ctx,
  img,
  finalWidth,
  finalHeight,
  {
    fitMode = "default", // 'default' | 'cover' | 'contain'
    focalX = 0.5, // 0..1
    focalY = 0.5, // 0..1
    zoom = 1, // >= 1
    outputMime = "image/webp",
    padBackground = "#FFFFFF",
  },
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (outputMime === "image/jpeg" || (fitMode === "contain" && padBackground !== "transparent")) {
    ctx.fillStyle = outputMime === "image/jpeg" && padBackground === "transparent" ? "#FFFFFF" : padBackground;
    ctx.fillRect(0, 0, finalWidth, finalHeight);
  } else {
    ctx.clearRect(0, 0, finalWidth, finalHeight);
  }

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;

  if (fitMode === "cover") {
    // Scale to cover target box without stretching, then crop around focal point
    const baseScale = Math.max(finalWidth / srcW, finalHeight / srcH);
    const scale = baseScale * Math.max(1, zoom);
    const cropW = finalWidth / scale;
    const cropH = finalHeight / scale;

    const maxOffsetX = Math.max(0, srcW - cropW);
    const maxOffsetY = Math.max(0, srcH - cropH);
    const sx = Math.min(maxOffsetX, Math.max(0, maxOffsetX * focalX));
    const sy = Math.min(maxOffsetY, Math.max(0, maxOffsetY * focalY));

    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, finalWidth, finalHeight);
  } else if (fitMode === "contain") {
    // Scale to fit completely inside target box without cropping or stretching
    const scale = Math.min(finalWidth / srcW, finalHeight / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const dx = Math.round((finalWidth - drawW) / 2);
    const dy = Math.round((finalHeight - drawH) / 2);

    ctx.drawImage(img, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
  } else {
    ctx.drawImage(img, 0, 0, finalWidth, finalHeight);
  }
}

/**
 * Gently quantizes RGBA channels to improve PNG deflate compression when a max file size limit is set.
 */
function writeQuantizedImageData(ctx, sourceImageData, step) {
  const quantized = new ImageData(
    new Uint8ClampedArray(sourceImageData.data),
    sourceImageData.width,
    sourceImageData.height,
  );
  const data = quantized.data;
  const half = step / 2;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, Math.round((data[i] + half) / step) * step);
    data[i + 1] = Math.min(255, Math.round((data[i + 1] + half) / step) * step);
    data[i + 2] = Math.min(255, Math.round((data[i + 2] + half) / step) * step);
    if (data[i + 3] > 0 && data[i + 3] < 255) {
      data[i + 3] = Math.min(255, Math.round((data[i + 3] + half) / step) * step);
    }
  }
  ctx.putImageData(quantized, 0, 0);
}

/**
 * Performs client-side image conversion, smart compression, and optional aspect-preserving cropping.
 *
 * Key optimizations to prevent file-size inflation:
 * 1. Uses 0.82 default quality (visually lossless sweet spot for WebP/JPEG).
 * 2. When preventSizeIncrease is true and output exceeds original size:
 *    - If same format and unresized, returns the original file untouched (0% inflation, 0 quality loss).
 *    - Otherwise, steps down quality within a visually-safe floor (down to 0.65) to beat original size.
 * 3. When maxFileSizeBytes is set (e.g., 2 MB limit for CartGalaxy), binary-searches quality
 *    to maximize visual quality while staying strictly under the size limit.
 */
export async function convertAndOptimizeImage(file, options = {}) {
  const {
    outputMime = "image/webp",
    quality = 0.82,
    maxWidth = null,
    maxHeight = null,
    maintainAspectRatio = true,
    customWidth = null,
    customHeight = null,
    fitMode = "default", // 'default' | 'cover' | 'contain'
    focalX = 0.5,
    focalY = 0.5,
    zoom = 1,
    padBackground = "#FFFFFF",
    preventSizeIncrease = true,
    maxFileSizeBytes = null,
  } = options;

  const normalizedBlob = await normalizeImageSource(file);
  const img = await loadImageElement(normalizedBlob);

  let finalWidth = img.naturalWidth;
  let finalHeight = img.naturalHeight;

  if (fitMode === "cover" || fitMode === "contain") {
    finalWidth = customWidth || maxWidth || img.naturalWidth;
    finalHeight = customHeight || maxHeight || img.naturalHeight;
  } else if (customWidth || customHeight) {
    if (maintainAspectRatio) {
      const fit = calculateAspectRatioFit(
        img.naturalWidth,
        img.naturalHeight,
        customWidth,
        customHeight,
      );
      finalWidth = fit.width;
      finalHeight = fit.height;
    } else {
      finalWidth = customWidth || img.naturalWidth;
      finalHeight = customHeight || img.naturalHeight;
    }
  } else if (
    maxFileSizeBytes &&
    outputMime === "image/png" &&
    outputBlob.size > maxFileSizeBytes
  ) {
    // PNG has no quality parameter in Canvas; gently quantize color levels to shrink zlib output
    const sourceImageData = ctx.getImageData(0, 0, finalWidth, finalHeight);
    let bestBlob = outputBlob;
    for (const step of [8, 16, 24, 32, 48]) {
      writeQuantizedImageData(ctx, sourceImageData, step);
      const candidate = await encodeCanvas(canvas, useOffscreen, outputMime, undefined);
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
      }
      if (candidate.size <= maxFileSizeBytes) {
        bestBlob = candidate;
        break;
      }
    }
    outputBlob = bestBlob;

    // If still over limit and dimensions aren't locked, proportionally downscale
    if (
      outputBlob.size > maxFileSizeBytes &&
      !customWidth &&
      !customHeight &&
      fitMode === "default"
    ) {
      let attempts = 0;
      while (outputBlob.size > maxFileSizeBytes && attempts < 3 && finalWidth > 160 && finalHeight > 160) {
        const scaleFactor = Math.min(
          0.85,
          Math.sqrt(maxFileSizeBytes / outputBlob.size) * 0.9,
        );
        finalWidth = Math.max(160, Math.round(finalWidth * scaleFactor));
        finalHeight = Math.max(160, Math.round(finalHeight * scaleFactor));
        canvas.width = finalWidth;
        canvas.height = finalHeight;
        drawImageToCanvas(ctx, img, finalWidth, finalHeight, {
          fitMode,
          focalX,
          focalY,
          zoom,
          outputMime,
          padBackground,
        });
        outputBlob = await encodeCanvas(canvas, useOffscreen, outputMime, undefined);
        attempts++;
      }
    }
  } else if (maxWidth || maxHeight) {
    const fit = calculateAspectRatioFit(
      img.naturalWidth,
      img.naturalHeight,
      maxWidth,
      maxHeight,
    );
    finalWidth = fit.width;
    finalHeight = fit.height;
  }

  const useOffscreen = typeof OffscreenCanvas !== "undefined";
  let canvas, ctx;

  if (useOffscreen) {
    canvas = new OffscreenCanvas(finalWidth, finalHeight);
    ctx = canvas.getContext("2d", { alpha: true });
  } else {
    canvas = document.createElement("canvas");
    canvas.width = finalWidth;
    canvas.height = finalHeight;
    ctx = canvas.getContext("2d", { alpha: true });
  }

  if (!ctx) {
    throw new Error("Canvas 2D context could not be initialized.");
  }

  drawImageToCanvas(ctx, img, finalWidth, finalHeight, {
    fitMode,
    focalX,
    focalY,
    zoom,
    outputMime,
    padBackground,
  });

  const isLossy =
    outputMime === "image/webp" ||
    outputMime === "image/jpeg" ||
    outputMime === "image/avif";
  let usedQuality = quality;
  let outputBlob = await encodeCanvas(canvas, useOffscreen, outputMime, usedQuality);
  let keptOriginal = false;

  const isSameFormat =
    file.type === outputMime ||
    (outputMime === "image/jpeg" && file.type === "image/jpg");
  const dimensionsUnchanged =
    finalWidth === img.naturalWidth &&
    finalHeight === img.naturalHeight &&
    fitMode === "default";

  // 1. Enforce maxFileSizeBytes (e.g. < 1 MB, < 2 MB, < 5 MB) using binary search on quality
  if (maxFileSizeBytes && isLossy && outputBlob.size > maxFileSizeBytes) {
    let low = 0.2;
    let high = usedQuality;
    let bestBlob = null;
    let bestQ = low;

    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      const candidate = await encodeCanvas(canvas, useOffscreen, outputMime, mid);
      if (candidate.size <= maxFileSizeBytes) {
        bestBlob = candidate;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (bestBlob) {
      outputBlob = bestBlob;
      usedQuality = Math.round(bestQ * 100) / 100;
    } else {
      outputBlob = await encodeCanvas(canvas, useOffscreen, outputMime, 0.2);
      usedQuality = 0.2;

      // If still over limit and dimensions aren't locked, proportionally downscale to meet target
      if (
        outputBlob.size > maxFileSizeBytes &&
        !customWidth &&
        !customHeight &&
        fitMode === "default"
      ) {
        let attempts = 0;
        while (outputBlob.size > maxFileSizeBytes && attempts < 3 && finalWidth > 160 && finalHeight > 160) {
          const scaleFactor = Math.min(
            0.85,
            Math.sqrt(maxFileSizeBytes / outputBlob.size) * 0.92,
          );
          finalWidth = Math.max(160, Math.round(finalWidth * scaleFactor));
          finalHeight = Math.max(160, Math.round(finalHeight * scaleFactor));
          canvas.width = finalWidth;
          canvas.height = finalHeight;
          drawImageToCanvas(ctx, img, finalWidth, finalHeight, {
            fitMode,
            focalX,
            focalY,
            zoom,
            outputMime,
            padBackground,
          });
          outputBlob = await encodeCanvas(canvas, useOffscreen, outputMime, 0.72);
          usedQuality = 0.72;
          attempts++;
        }
      }
    }
  } else if (
    maxFileSizeBytes &&
    outputMime === "image/png" &&
    outputBlob.size > maxFileSizeBytes
  ) {
    // PNG has no quality parameter in Canvas; gently quantize color levels to shrink zlib output
    const sourceImageData = ctx.getImageData(0, 0, finalWidth, finalHeight);
    let bestBlob = outputBlob;
    for (const step of [8, 16, 24, 32, 48]) {
      writeQuantizedImageData(ctx, sourceImageData, step);
      const candidate = await encodeCanvas(canvas, useOffscreen, outputMime, undefined);
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
      }
      if (candidate.size <= maxFileSizeBytes) {
        bestBlob = candidate;
        break;
      }
    }
    outputBlob = bestBlob;

    // If still over limit and dimensions aren't locked, proportionally downscale
    if (
      outputBlob.size > maxFileSizeBytes &&
      !customWidth &&
      !customHeight &&
      fitMode === "default"
    ) {
      let attempts = 0;
      while (outputBlob.size > maxFileSizeBytes && attempts < 3 && finalWidth > 160 && finalHeight > 160) {
        const scaleFactor = Math.min(
          0.85,
          Math.sqrt(maxFileSizeBytes / outputBlob.size) * 0.9,
        );
        finalWidth = Math.max(160, Math.round(finalWidth * scaleFactor));
        finalHeight = Math.max(160, Math.round(finalHeight * scaleFactor));
        canvas.width = finalWidth;
        canvas.height = finalHeight;
        drawImageToCanvas(ctx, img, finalWidth, finalHeight, {
          fitMode,
          focalX,
          focalY,
          zoom,
          outputMime,
          padBackground,
        });
        outputBlob = await encodeCanvas(canvas, useOffscreen, outputMime, undefined);
        attempts++;
      }
    }
  }

  // 2. Prevent size increase when converting/compressing
  if (preventSizeIncrease && outputBlob.size >= file.size) {
    if (isSameFormat && dimensionsUnchanged && (!maxFileSizeBytes || file.size <= maxFileSizeBytes)) {
      // Original file is already smaller in the exact same format & dimensions
      outputBlob = file;
      keptOriginal = true;
    } else if (isLossy) {
      // Try stepping down within a visually-safe perceptual floor so we don't inflate file size
      const floor = Math.max(0.65, quality - 0.22);
      if (usedQuality > floor) {
        let bestBlob = outputBlob;
        let bestQ = usedQuality;
        const steps = [
          Math.max(floor, usedQuality - 0.08),
          Math.max(floor, usedQuality - 0.14),
          floor,
        ];
        for (const q of steps) {
          const candidate = await encodeCanvas(canvas, useOffscreen, outputMime, q);
          if (candidate.size < bestBlob.size) {
            bestBlob = candidate;
            bestQ = q;
          }
          if (candidate.size < file.size) {
            break;
          }
        }
        outputBlob = bestBlob;
        usedQuality = Math.round(bestQ * 100) / 100;
      }
    }
  } else if (
    maxFileSizeBytes &&
    outputMime === "image/png" &&
    outputBlob.size > maxFileSizeBytes
  ) {
    // PNG has no quality parameter in Canvas; gently quantize color levels to shrink zlib output
    const sourceImageData = ctx.getImageData(0, 0, finalWidth, finalHeight);
    let bestBlob = outputBlob;
    for (const step of [8, 16, 24, 32, 48]) {
      writeQuantizedImageData(ctx, sourceImageData, step);
      const candidate = await encodeCanvas(canvas, useOffscreen, outputMime, undefined);
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
      }
      if (candidate.size <= maxFileSizeBytes) {
        bestBlob = candidate;
        break;
      }
    }
    outputBlob = bestBlob;

    // If still over limit and dimensions aren't locked, proportionally downscale
    if (
      outputBlob.size > maxFileSizeBytes &&
      !customWidth &&
      !customHeight &&
      fitMode === "default"
    ) {
      let attempts = 0;
      while (outputBlob.size > maxFileSizeBytes && attempts < 3 && finalWidth > 160 && finalHeight > 160) {
        const scaleFactor = Math.min(
          0.85,
          Math.sqrt(maxFileSizeBytes / outputBlob.size) * 0.9,
        );
        finalWidth = Math.max(160, Math.round(finalWidth * scaleFactor));
        finalHeight = Math.max(160, Math.round(finalHeight * scaleFactor));
        canvas.width = finalWidth;
        canvas.height = finalHeight;
        drawImageToCanvas(ctx, img, finalWidth, finalHeight, {
          fitMode,
          focalX,
          focalY,
          zoom,
          outputMime,
          padBackground,
        });
        outputBlob = await encodeCanvas(canvas, useOffscreen, outputMime, undefined);
        attempts++;
      }
    }
  }

  // Clean up canvas dimensions to free GPU memory
  canvas.width = 0;
  canvas.height = 0;

  return {
    blob: outputBlob,
    width: finalWidth,
    height: finalHeight,
    outputMime: keptOriginal
      ? file.type || outputMime
      : outputBlob.type || outputMime,
    usedQuality,
    keptOriginal,
  };
}

export function formatBytes(bytes, decimals = 1) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}
