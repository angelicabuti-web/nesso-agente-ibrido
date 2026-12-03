import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const root = dirname(dirname(fileURLToPath(import.meta.url)));
export const port = Number(process.env.PORT || 8787);
export const chromaUrl = new URL(process.env.CHROMA_URL || 'http://localhost:8000');
export const collectionName = process.env.CHROMA_COLLECTION || 'nesso_manual_v1';
export const python = process.env.NESSO_PYTHON || join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
