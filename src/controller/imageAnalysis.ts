// src/controller/imageAnalysis.ts
import { Request, Response } from 'express';
import exifr from 'exifr';
import sharp from 'sharp';
import crypto from 'crypto';
import axios from 'axios';
import path from 'path';
import { calculateImageHash, extractHiddenData, reverseImageSearch } from '../configs/helpers';

const ok = (res: Response, data: any) => res.json({ success: true, ...data });
const fail = (res: Response, code: number, message: string) =>
  res.status(code).json({ success: false, error: message });

export const analyzeUploadedImage = async (req: Request, res: Response) => {
  try {
    if (!req.file) return fail(res, 400, 'No file uploaded');

    const imageBuffer = req.file.buffer;
    const originalName = req.file.originalname;

    // Metadata
    const exifData = await exifr.parse(imageBuffer, {
      gps: true, exif: true, iptc: true, icc: true, jfif: true,
      ihdr: true, tiff: true, makerNote: true, userComment: true
    }).catch(err => ({ _error: err.message }));

    const sharpMeta = await sharp(imageBuffer).metadata();

    // Cryptographic hashes
    const md5 = crypto.createHash('md5').update(imageBuffer).digest('hex');
    const sha1 = crypto.createHash('sha1').update(imageBuffer).digest('hex');
    const sha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');

    // Perceptual hash
    const pHash = await calculateImageHash(imageBuffer).catch(e => `error:${e.message}`);

    // Basic LSB stats
    const lsb = await extractHiddenData(imageBuffer);

    // Reverse image search entry points
    const reverse = await reverseImageSearch(imageBuffer);

    return ok(res, {
      filename: originalName,
      size: req.file.size,
      mimetype: req.file.mimetype,
      hashes: { md5, sha1, sha256, pHash },
      sharp: sharpMeta,
      exif: exifData,
      lsb,
      reverse
    });
  } catch (error: any) {
    console.error('analyzeUploadedImage error:', error);
    return fail(res, 500, error.message || 'Internal error');
  }
};

export const analyzeImageFromUrl = async (req: Request, res: Response) => {
  try {
    const { imageUrl } = req.body || {};
    if (!imageUrl) return fail(res, 400, 'imageUrl is required');

    const response = await axios.get<ArrayBuffer>(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 15000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });

    const contentType = response.headers['content-type']?.toLowerCase() || '';
    if (!contentType.startsWith('image/')) {
      return fail(res, 400, `URL did not return an image. Got: ${contentType}`);
    }

    let buffer = Buffer.from(response.data);

    // Convert unsupported formats to JPEG
    const supportedMimeTypes = ['image/jpeg', 'image/png', 'image/bmp', 'image/tiff'];
    if (!supportedMimeTypes.includes(contentType)) {
      const convertedBuffer = await sharp(buffer).jpeg().toBuffer();
      buffer = Buffer.from(convertedBuffer);
    }

    // Synthesize an Express.Multer.File-like object so we can reuse the logic
    req.file = {
      fieldname: 'image',
      originalname: path.basename(imageUrl) || 'downloaded-image',
      encoding: '7bit',
      mimetype: supportedMimeTypes.includes(contentType) ? contentType : 'image/jpeg',
      size: buffer.length,
      destination: '',
      filename: '',
      path: '',
      buffer,
      stream: undefined as any
    } as unknown as Express.Multer.File;

    return analyzeUploadedImage(req, res);
  } catch (error: any) {
    console.error('analyzeImageFromUrl error:', error);
    return fail(res, 500, error.message || 'Internal error');
  }
};
