import { Request, Response } from 'express';
import exifr from 'exifr';
import sharp from 'sharp';
import crypto from 'crypto';
import axios from 'axios';
import path from 'path';
import { calculateImageHash, extractHiddenData, reverseImageSearch } from '../configs/helpers';

/**
 * Controller to analyze an uploaded image file.
 * Extracts metadata, calculates hashes, checks for steganography, and generates reverse image search links.
 */
export const analyzeUploadedImage = async (req: Request, res: Response) => {
  try {
    // Ensure a file was uploaded
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const imageBuffer = req.file.buffer;
    const originalName = req.file.originalname;

    // Extract EXIF and other metadata using exifr
    const exifData = await exifr.parse(imageBuffer, {
      gps: true, exif: true, iptc: true, icc: true, jfif: true,
      ihdr: true, tiff: true, makerNote: true, userComment: true
    }).catch(err => ({ error: err.message }));

    // Extract image properties like dimensions, format, etc.
    const sharpMetadata = await sharp(imageBuffer).metadata();

    // Compute file-level cryptographic hashes
    const fileHash = {
      md5: crypto.createHash('md5').update(imageBuffer).digest('hex'),
      sha1: crypto.createHash('sha1').update(imageBuffer).digest('hex'),
      sha256: crypto.createHash('sha256').update(imageBuffer).digest('hex')
    };

    // Calculate perceptual hash for duplicate/similar image detection
    const perceptualHash = await calculateImageHash(imageBuffer).catch(err => ({ error: err.message }));

    // Analyze image for possible hidden data (steganography)
    const hiddenData = await extractHiddenData(imageBuffer);

    // Generate reverse image search URLs
    const reverseSearchUrls = await reverseImageSearch(imageBuffer);

    // Extract geolocation data if available
    const locationData = (exifData && exifData.latitude && exifData.longitude) ? {
      latitude: exifData.latitude,
      longitude: exifData.longitude,
      altitude: exifData.altitude || null,
      googleMapsUrl: `https://www.google.com/maps?q=${exifData.latitude},${exifData.longitude}`,
      coordinates: `${exifData.latitude}, ${exifData.longitude}`
    } : null;

    // Extract date/time information from metadata
    const dateTimeData = exifData ? {
      dateTimeOriginal: exifData.DateTimeOriginal || null,
      dateTime: exifData.DateTime || null,
      createDate: exifData.CreateDate || null,
      modifyDate: exifData.ModifyDate || null,
      timeZone: exifData.TimeZoneOffset || null
    } : null;

    // Extract camera and device information
    const cameraData = exifData ? {
      make: exifData.Make || null,
      model: exifData.Model || null,
      software: exifData.Software || null,
      lens: exifData.LensModel || null,
      focalLength: exifData.FocalLength || null,
      aperture: exifData.FNumber || null,
      iso: exifData.ISO || null,
      shutterSpeed: exifData.ShutterSpeedValue || exifData.ExposureTime || null,
      flash: exifData.Flash || null,
      whiteBalance: exifData.WhiteBalance || null
    } : null;

    // Send response with all gathered image insights
    res.json({
      success: true,
      filename: originalName,
      fileInfo: {
        size: req.file.size,
        mimetype: req.file.mimetype,
        sizeFormatted: (req.file.size / 1024 / 1024).toFixed(2) + ' MB'
      },
      imageProperties: sharpMetadata,
      location: locationData,
      dateTime: dateTimeData,
      camera: cameraData,
      hashes: {
        file: fileHash,
        perceptual: perceptualHash
      },
      hiddenData,
      reverseSearch: reverseSearchUrls,
      exifRaw: exifData,
      metadata: sharpMetadata
    });

  } catch (error: any) {
    console.error('Analysis error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Controller to analyze an image from a remote URL.
 * Downloads the image, simulates an upload, and reuses the uploaded image analysis.
 */
export const analyzeImageFromUrl = async (req: Request, res: Response) => {
  try {
    const { imageUrl } = req.body;

    if (!imageUrl) {
      return res.status(400).json({ error: 'No image URL provided' });
    }

    // Download image from the provided URL
    const response = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 30000, // Timeout after 30s
      maxContentLength: 50 * 1024 * 1024 // Max 50MB image
    });

    // Simulate uploaded file structure for reuse in analyzeUploadedImage
    req.file = {
      buffer: Buffer.from(response.data),
      originalname: path.basename(imageUrl) || 'downloaded-image',
      size: response.data.byteLength,
      mimetype: response.headers['content-type'] || 'image/jpeg'
    } as Express.Multer.File;

    // Reuse the existing logic
    return analyzeUploadedImage(req, res);

  } catch (error: any) {
    console.error('URL analysis error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};
