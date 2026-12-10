export const port = Number(process.env.PORT || 8787);
export const chromaUrl = new URL(process.env.CHROMA_URL || 'http://localhost:8000');
export const collectionName = process.env.CHROMA_COLLECTION || 'nesso_manual_v1';
