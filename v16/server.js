import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './backend/config/db.js';
import { seedDatabase } from './db/seed.js';
import { authRouter } from './backend/modules/auth/auth.controller.js';
import { inspeccionesRouter } from './backend/modules/inspecciones/inspecciones.controller.js';
import { observacionesRouter } from './backend/modules/observaciones/observaciones.controller.js';
import { recetasRouter } from './backend/modules/recetas/recetas.controller.js';
import { usuariosRouter } from './backend/modules/usuarios/usuarios.controller.js';
import { dashboardRouter } from './backend/modules/dashboard/dashboard.controller.js';
import { databaseRouter } from './backend/modules/database/database.controller.js';
import { simuladorRouter } from './backend/modules/simulador/simulador.controller.js';
import { auditoriaRouter } from './backend/modules/auditoria/auditoria.controller.js';
import { alertasRouter } from './backend/modules/alertas/alertas.controller.js';
import { importarRouter } from './backend/modules/importar/importar.controller.js';
import {
  configRouter,
  getSeguridadConfig,
  onSecurityConfigChange,
} from './backend/modules/config/config.controller.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const isProduction = process.env.NODE_ENV === 'production';
  const PORT = isProduction ? Number(process.env.PORT) || 3000 : 3000;

  // Configuración CORS con lista blanca estricta de orígenes permitidos (nunca *) y credenciales
  const defaultAllowedOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://proyecto-aceros-aza-completo.vercel.app',
  ];
  const rawAllowedOrigins = [process.env.ALLOWED_ORIGINS, process.env.CORS_ORIGIN]
    .filter(Boolean)
    .join(',');
  const parsedOrigins = rawAllowedOrigins
    ? rawAllowedOrigins
        .split(',')
        .map((o) => o.trim())
        .filter((o) => Boolean(o) && o !== '*')
    : [];
  const allowedOrigins = Array.from(new Set([...defaultAllowedOrigins, ...parsedOrigins]));

  const corsBaseOptions = {
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-service-token', 'X-Requested-With'],
  };

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');

      // Permitir peticiones sin origen (ej. Postman, cURL, telemetría de servidor)
      if (!origin) {
        return callback(null, { ...corsBaseOptions, origin: false });
      }

      // Permitir peticiones del mismo host cuando frontend y backend comparten dominio (incl. proxy inverso)
      let isSameHost = false;
      try {
        const originHost = new URL(origin).host;
        const forwardedHost = (req.get('x-forwarded-host') || '').split(',')[0].trim();
        const requestHost = req.get('host');
        if (
          (forwardedHost && originHost === forwardedHost) ||
          (requestHost && originHost === requestHost)
        ) {
          isSameHost = true;
        }
      } catch {
        isSameHost = false;
      }

      if (isSameHost || allowedOrigins.includes(origin)) {
        return callback(null, { ...corsBaseOptions, origin });
      }

      return callback(new Error('No permitido por CORS'));
    })
  );

  // Encabezados de seguridad HTTP con Helmet
  if (isProduction) {
    app.use(
      helmet({
        xFrameOptions: { action: 'deny' },
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      })
    );
  } else {
    // En desarrollo local/preview: políticas estrictas completas en toda la API REST
    app.use(
      '/api',
      helmet({
        xFrameOptions: { action: 'deny' },
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      })
    );
    // Para Vite dev middleware, mantener encabezados base sin bloquear HMR/iframe de desarrollo
    app.use(
      helmet({
        contentSecurityPolicy: false,
        xFrameOptions: false,
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      })
    );
  }

  app.use(cookieParser());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  console.log('[SISTEMA] Inicializando conexión a base de datos (LibSQL / Turso)...');
  await getDb();
  if (!isProduction) {
    await seedDatabase(false);
  }

  // Limitador de tasa dinámico para endpoints críticos de autenticación
  let securityCfg = await getSeguridadConfig();
  const buildAuthLimiter = (cfg) =>
    rateLimit({
      windowMs: cfg.RATE_LIMIT_WINDOW_MS,
      max: cfg.RATE_LIMIT_MAX_REQ,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Demasiados intentos. Intente de nuevo en 15 minutos.' },
    });

  let activeAuthLimiter = buildAuthLimiter(securityCfg);
  onSecurityConfigChange((updatedCfg) => {
    securityCfg = updatedCfg;
    activeAuthLimiter = buildAuthLimiter(updatedCfg);
  });

  const dynamicAuthLimiter = (req, res, next) => activeAuthLimiter(req, res, next);

  // Registro de rutas API REST
  app.use('/api/auth/login', dynamicAuthLimiter);
  app.use('/api/auth/recuperar-password', dynamicAuthLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/inspecciones', inspeccionesRouter);
  app.use('/api/observaciones', observacionesRouter);
  app.use('/api/recetas', recetasRouter);
  app.use('/api/usuarios', usuariosRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/database', databaseRouter);
  app.use('/api/simulador', simuladorRouter);
  app.use('/api/admin/auditoria', auditoriaRouter);
  app.use('/api/alertas', alertasRouter);
  app.use('/api/importar', importarRouter);
  app.use('/api/config', configRouter);

  // Endpoint de verificación de salud
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'OK',
      sistema: 'Sistema Web de Monitoreo y Trazabilidad del Trefilado',
      empresa: 'Aceros AZA',
      desarrolladores: ['Lancelot Castro', 'Rodrigo Mancilla'],
      timestamp: new Date().toISOString()
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[SISTEMA] Vite montado en Express en modo desarrollo (JavaScript puro).');
  } else {
    // 🚀 ARQUITECTURA CLOUD (ES4): El frontend está en Vercel.
    // Render solo expone la API REST (/api/...) y NO sirve archivos estáticos.
      console.log('[SISTEMA] Modo API (producción). Frontend servido por Vercel.');
  }

  // Manejador de errores de CORS para responder JSON 403 controlado
  app.use((err, _req, res, next) => {
    if (err && err.message === 'No permitido por CORS') {
      return res.status(403).json({ error: 'No permitido por CORS' });
    }
    return next(err);
  });

  app.listen(PORT, () => {
    console.log(`[SISTEMA] Servidor corriendo en http://localhost:${PORT}`);
    console.log(`[SISTEMA] Aceros AZA — Monitoreo de Trefilado listo en Node.js + Express (JavaScript).`);
  });
}

startServer().catch((err) => {
  console.error('[FATAL] Error al iniciar el servidor:', err);
  process.exit(1);
});
