import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import morgan from 'morgan';
import { customAlphabet } from 'nanoid';
import Url from './models/Url.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/url_shortener';
const allowOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000').split(',');

app.use(cors({ origin: allowOrigins, credentials: true }));
app.use(express.json());
app.use(morgan('dev'));

const nanoid = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', 6);

function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Create or find short URL
app.post('/api/shorten', async (req, res) => {
  try {
    const { url: originalUrl } = req.body || {};
    if (!originalUrl || !isValidHttpUrl(originalUrl)) {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    // Idempotent: reuse record if exists
    const existing = await Url.findOne({ original_url: originalUrl });
    if (existing) {
      const shortUrl = buildShortUrl(req, existing.short_code);
      return res.json({ shortCode: existing.short_code, shortUrl, originalUrl });
    }

    let shortCode;
    // Ensure unique shortcode
    while (true) {
      shortCode = nanoid();
      const found = await Url.findOne({ short_code: shortCode });
      if (!found) break;
    }

    const doc = await Url.create({ original_url: originalUrl, short_code: shortCode });
    const shortUrl = buildShortUrl(req, doc.short_code);
    res.status(201).json({ shortCode: doc.short_code, shortUrl, originalUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Redirect handler
app.get('/:shortcode', async (req, res) => {
  try {
    const code = req.params.shortcode;
    const doc = await Url.findOneAndUpdate(
      { short_code: code },
      { $inc: { visits: 1 } },
      { new: true }
    );
    if (!doc) return res.status(404).send('Not found');
    res.redirect(301, doc.original_url);
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});

// Admin listing (no auth; demo only)
app.get('/api/admin/urls', async (_req, res) => {
  const items = await Url.find().sort({ createdAt: -1 }).lean();
  res.json(items);
});

function buildShortUrl(req, code) {
  const base = process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
  return `${base.replace(/\/$/, '')}/${code}`;
}

async function start() {
  try {
    await mongoose.connect(mongoUri, { dbName: process.env.MONGO_DB || 'url_shortener' });
    console.log('MongoDB connected');
    app.listen(port, () => console.log(`Server listening on http://localhost:${port}`));
  } catch (err) {
    console.error('Failed to start server', err);
    process.exit(1);
  }
}

start();



