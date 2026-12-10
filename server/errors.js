import { DataAgentError } from '../data_agents/client.js';

export class AppError extends Error {
  constructor(code, message, status = 502, isPublic = true) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.public = isPublic;
  }
}

export function publicError(error) {
  if (error instanceof DataAgentError) return { status: 503, message: error.message };
  if (error instanceof AppError) {
    return { status: error.status, message: error.public ? error.message : 'Non riesco a rispondere adesso. Riprova tra poco.' };
  }
  return { status: 502, message: 'Non riesco a rispondere adesso. Riprova tra poco; se è urgente, apri Ho bisogno di aiuto da una persona.' };
}
