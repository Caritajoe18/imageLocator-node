import express from 'express';
import multer from 'multer';
import { analyzeImageFromUrl, analyzeUploadedImage } from '../controller/imageAnalysis';

const router = express.Router();
const upload = multer();

router.post('/analyze', upload.single('image'), analyzeUploadedImage);
router.post('/analyze-url', analyzeImageFromUrl);

export default router;
