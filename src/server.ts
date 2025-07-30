import express, { Application } from 'express';
import multer from 'multer';
import exifr from 'exifr';
import sharp from 'sharp';
//import axios from 'axios';
import cors from 'cors';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import Jimp from 'jimp';
//import imageHash from 'image-hash';

const app: Application = express();
const PORT: number = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json());