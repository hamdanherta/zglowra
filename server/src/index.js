import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/auth.routes.js';
import publicRoutes from './routes/public.routes.js';
import customerRoutes from './routes/customer.routes.js';
import adminRoutes from './routes/admin.routes.js';
import supplierRoutes from './routes/supplier.routes.js';
import systemRoutes from './routes/system.routes.js';
import { checkLicenseMiddleware } from './middlewares/license.middleware.js';
import orderService from './services/order.service.js';
import pool from './database/db.js';
import { runMigration } from './database/migrate.js';
import { runSeeder } from './database/seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Trust Railway / reverse proxy headers (required for express-rate-limit)
app.set('trust proxy', 1);

// CORS setup (supports localhost dev, comma-separated CLIENT_URL, and *.vercel.app)
const configuredOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean)
  : [];

const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  ...configuredOrigins,
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (
      configuredOrigins.includes('*') ||
      allowedOrigins.includes(normalized) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)
    ) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} tidak diizinkan oleh CORS`));
  },
  credentials: true,
  exposedHeaders: ['Content-Disposition'],
}));

app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Static uploads serving
const uploadsDir = path.resolve(__dirname, '../uploads');
app.use('/uploads', express.static(uploadsDir));

// Rate limit on login/register to satisfy Security requirement
const authLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: { success: false, message: 'Terlalu banyak percobaan. Silakan coba lagi beberapa saat kemudian.' },
});

// System / License Status Check (Always accessible)
app.use('/api/system', systemRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', name: 'ZGlowra API', timestamp: new Date().toISOString() });
});

// Remote License Lock Middleware (Blocks API requests when locked via Google Sheets)
app.use(checkLicenseMiddleware);

// Application Business Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api', publicRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/supplier', supplierRoutes);

// Periodic background check to cancel expired unpaid orders (every 5 minutes)
setInterval(() => {
  orderService.cancelExpiredOrders().catch(err => {
    console.error('Error running auto-cancel job:', err.message);
  });
}, 5 * 60 * 1000);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Terjadi kesalahan pada server.',
  });
});

// Auto-migrate & auto-seed once if starting against a brand-new empty database (e.g. Railway MySQL)
async function bootstrapDatabase(maxRetries = 5) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await runMigration();
      const [rows] = await pool.query('SELECT COUNT(*) as total FROM users');
      if ((rows[0]?.total || 0) === 0) {
        console.log('[ZGlowra Bootstrap] Database kosong terdeteksi, menjalankan seed awal otomatis...');
        await runSeeder();
      }
      await orderService.cancelExpiredOrders();
      console.log('[ZGlowra Bootstrap] Database siap digunakan.');
      return;
    } catch (err) {
      console.error(`[ZGlowra Bootstrap] Percobaan ${attempt}/${maxRetries} gagal:`, err.message);
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }
    }
  }
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[ZGlowra Backend] Server berjalan di http://localhost:${PORT}`);
  bootstrapDatabase();
});

