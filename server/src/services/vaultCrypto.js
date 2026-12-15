import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * AES-256-GCM with a fresh random IV per secret. The user's id and the entry's id are bound in as
 * additional data, so an encrypted value copied into another user's vault (or another entry) fails to
 * decrypt instead of revealing anything.
 */
const aad = (userId, entryId) => Buffer.from(`vault:${userId}:${entryId}`);

export function encryptSecret(plain, userId, entryId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.vaultKey, iv);
  cipher.setAAD(aad(userId, entryId));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

export function decryptSecret({ iv, tag, data }, userId, entryId) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', env.vaultKey, Buffer.from(iv, 'base64'));
  decipher.setAAD(aad(userId, entryId));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}
