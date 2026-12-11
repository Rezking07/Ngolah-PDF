export const APP_NAME = 'OlahPDF'
export const REPO_URL = 'https://github.com/'

/** Alamat server konversi. Diisi saat build: VITE_SERVER_URL=https://xxx.hf.space */
export const SERVER_URL: string = (import.meta.env.VITE_SERVER_URL ?? '').replace(/\/$/, '')

export const MB = 1024 * 1024
export const MAX_BROWSER_FILE = 200 * MB
export const MAX_SERVER_FILE = 50 * MB
