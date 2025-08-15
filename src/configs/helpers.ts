import imghash from 'imghash';
import { Jimp } from "jimp";
import path from "path";
import fs from "fs";
import { promises as fsp } from "fs";
import { file as tmpFile } from "tmp-promise";

/**
 * Calculates a perceptual hash for a given image buffer.
 * Uses a temporary file since `imghash` does not support direct Buffer input.
 */
export const calculateImageHash = async (buffer: Buffer): Promise<string> => {
  const { path: tmpPath, cleanup } = await tmpFile({ postfix: '.jpg' });

  try {
    await fsp.writeFile(tmpPath, buffer);
    const hash = await imghash.hash(tmpPath, 16, 'hex');
    return hash;
  } catch (error) {
    throw error;
  } finally {
    cleanup(); // Clean up temp file even on error
  }
};

/**
 * Analyzes an image buffer for possible steganography via LSBs.
 * @param buffer - Image buffer to analyze.
 * @returns Analysis result with suspicious pixel ratio and sample LSB data.
 */
export const extractHiddenData = async (buffer: Buffer): Promise<{
  suspiciousPixelRatio: number;
  potentialHiddenData: boolean;
  lsbSample: string;
} | { error: string }> => {
  try {
    const image = await Jimp.read(buffer);
    const width = image.width;
    const height = image.height;

    let suspiciousPixels = 0;
    let lsbData = "";

    image.scan(0, 0, width, height, (x: number, y: number, idx: number) => {
      const red = image.bitmap.data[idx];
      const green = image.bitmap.data[idx + 1];
      const blue = image.bitmap.data[idx + 2];

      if ((red & 1) || (green & 1) || (blue & 1)) {
        suspiciousPixels++;
      }

      if (x < 100 && y < 100) {
        lsbData +=
          (red & 1).toString() + (green & 1).toString() + (blue & 1).toString();
      }
    });

    return {
      suspiciousPixelRatio: suspiciousPixels / (width * height),
      potentialHiddenData: lsbData.length > 0,
      lsbSample: lsbData.substring(0, 200),
    };
  } catch (error: any) {
    return { error: error.message };
  }
};

/**
 * Simulates a reverse image search by returning search engine URLs.
 * @param imageBuffer - Buffer of the uploaded image.
 * @returns Object containing search URLs for various engines.
 */
export const reverseImageSearch = async (
  imageBuffer: Buffer
): Promise<
  | {
      google: string;
      tineye: string;
      yandex: string;
      bing: string;
    }
  | { error: string }
> => {
  try {
    const base64Image = imageBuffer.toString("base64");
    const tempDir = path.join(__dirname, "temp");

    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir);
    }

    const tempPath = path.join(tempDir, `search_${Date.now()}.jpg`);
    fs.writeFileSync(tempPath, imageBuffer);

    setTimeout(() => {
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath);
      }
    }, 5000);

    return {
      google: `https://lens.google.com/uploadbyurl?url=data:image/jpeg;base64,${base64Image}`,
      tineye: "https://tineye.com/",
      yandex: "https://yandex.com/images/",
      bing: "https://www.bing.com/images/search?view=detailv2&iss=sbi",
    };
  } catch (error: any) {
    return { error: error.message };
  }
};
