export const APP_NAME = 'OlahPDF'
export const REPO_URL = 'https://github.com/'

/** Alamat server konversi. Diisi saat build: VITE_SERVER_URL=https://xxx.onrender.com */
export const SERVER_URL: string = (import.meta.env.VITE_SERVER_URL ?? '').replace(/\/$/, '')

export const MB = 1024 * 1024
export const GB = 1024 * MB
export const MAX_BROWSER_FILE = 200 * MB
/** Harus sama dengan MAX_UPLOAD_MB di server (25 MB di Render gratis). */
export const MAX_SERVER_FILE = Number(import.meta.env.VITE_SERVER_MAX_MB ?? 25) * MB
