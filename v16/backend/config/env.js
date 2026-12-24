import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const NODE_ENV = process.env.NODE_ENV || 'development';
export const PORT = NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
export const JWT_SECRET = process.env.JWT_SECRET || 'aza-trefilado-jwt-secret-2026-cambiar-en-produccion';
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8';
export const SERVICE_TOKEN = process.env.SERVICE_TOKEN || 'AZA-TREFILADO-SERVICE-TOKEN-2026';
export const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'db', 'trefilado.db');
export const TURSO_DATABASE_URL = process.env.TURSO_DATABASE_URL || '';
export const TURSO_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN || '';
export const TURSO_DATABASE_URL_DEV = process.env.TURSO_DATABASE_URL_DEV || '';
export const TURSO_AUTH_TOKEN_DEV = process.env.TURSO_AUTH_TOKEN_DEV || '';
export const TURSO_DATABASE_URL_TEST = process.env.TURSO_DATABASE_URL_TEST || '';
export const TURSO_AUTH_TOKEN_TEST = process.env.TURSO_AUTH_TOKEN_TEST || '';
export const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
export const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000';
export const LOG_LEVEL = process.env.LOG_LEVEL || 'info';
