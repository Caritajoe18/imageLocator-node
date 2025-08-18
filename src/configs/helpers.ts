import imghash from 'imghash';
import { Jimp } from "jimp";
import * as JimpNS from "jimp";
import path from 'path';
import fs from 'fs';
import { promises as fsp } from 'fs';
import { file as tmpFile } from 'tmp-promise';

/** Perceptual hash (hex, 16x16) using a temp file because imghash wants a path */
export const calculateImageHash = async (buffer: Buffer): Promise<string> => {
  const { path: tmpPath, cleanup } = await tmpFile({ postfix: '.jpg' });
  try {
    await fsp.writeFile(tmpPath, buffer);
    return await imghash.hash(tmpPath, 16, 'hex');
  } finally {
    await cleanup();
  }
};

/** Very basic LSB check (quick heuristic, not production SPN/PRNU) */
export const extractHiddenData = async (buffer: Buffer) => {
  try {
    const img = await Jimp.read(buffer);
    // Sample a subset of pixels to keep it fast
    let ones = 0, zeros = 0, sampled = 0;
    const stepX = Math.max(1, Math.floor(img.bitmap.width / 200));
    const stepY = Math.max(1, Math.floor(img.bitmap.height / 200));

    for (let y = 0; y < img.bitmap.height; y += stepY) {
      for (let x = 0; x < img.bitmap.width; x += stepX) {
        const { r, g, b } = JimpNS.intToRGBA(img.getPixelColor(x, y));
        // Count least significant bits
        ones += (r & 1) + (g & 1) + (b & 1);
        zeros += ((r & 1) ^ 1) + ((g & 1) ^ 1) + ((b & 1) ^ 1);
        sampled++;
      }
    }

    const total = ones + zeros || 1;
    const onesPct = +(100 * ones / total).toFixed(2);
    const zerosPct = +(100 * zeros / total).toFixed(2);

    // This is NOT a stego detector; it’s a hint for randomness balance.
    return {
      sampledPixels: sampled,
      lsbOnesPct: onesPct,
      lsbZerosPct: zerosPct
    };
  } catch (err: any) {
    return { error: err.message };
  }
};

/**
 * Reverse image search helpers.
 * Best practice: expose a temporary URL (S3 presigned or similar).
 * As a local-only fallback, we’ll write a temp file and return engine entry points.
 */
export const reverseImageSearch = async (buffer: Buffer) => {
  // Write a temp file so user can manually upload on the search page
  const { path: tmpPath, cleanup } = await tmpFile({ postfix: '.jpg' });
  await fsp.writeFile(tmpPath, buffer);

  // Auto-delete temp file later; give caller a few seconds to read the path
  const tempPath = tmpPath;
  setTimeout(async () => {
    try { await cleanup(); } catch { }
    try { fs.existsSync(tempPath) && fs.unlinkSync(tempPath); } catch { }
  }, 15000);

  return {
    hint: 'Upload the saved temp file on each engine search page.',
    tempFile: tempPath, // for local manual upload
    googleLens: 'https://lens.google.com/',
    tineye: 'https://tineye.com/',
    yandex: 'https://yandex.com/images/',
    bing: 'https://www.bing.com/images/search?iss=sbi'
  };
};
