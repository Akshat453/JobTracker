import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User, Vault } from '../models/index.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { assertObjectId } from '../utils/helpers.js';
import { encryptSecret, decryptSecret } from '../services/vaultCrypto.js';

/**
 * Saved job-board passwords. Listing shows labels only. Seeing, copying, adding, changing or deleting
 * a password needs the vault unlocked with the account password; unlocking gives a 10-minute vault
 * token (signed with its own key, so it can't be used as a login token, nor a login token as this).
 */
const MAX_ENTRIES = 10;
const UNLOCK_MINUTES = 10;
const vaultSecret = () => crypto.createHmac('sha256', env.jwtSecret).update('vault-unlock').digest();

const requireConfigured = () => { if (!env.vaultKey) throw ApiError.badRequest('Saved passwords are not set up on this server (VAULT_KEY is missing)'); };

/** Checks the X-Vault-Token header for the signed-in user. */
function requireUnlocked(req) {
  requireConfigured();
  const token = req.get('x-vault-token') || '';
  let payload;
  try { payload = jwt.verify(token, vaultSecret(), { audience: 'vault' }); } catch { throw ApiError.forbidden('Unlock your saved passwords first'); }
  const pwChanged = req.user.passwordChangedAt && payload.iat < Math.floor(req.user.passwordChangedAt.getTime() / 1000);
  if (payload.sub !== String(req.user._id) || pwChanged) throw ApiError.forbidden('Unlock your saved passwords first');
}

const loadVault = async (userId, withSecrets = false) => {
  const q = Vault.findOne({ user: userId });
  if (withSecrets) q.select('+entries.iv +entries.tag +entries.data');
  return q;
};
const listOf = (vault) => (vault?.toJSON().entries || []);

export const getVault = asyncHandler(async (req, res) => {
  const vault = await loadVault(req.user._id);
  res.json({ configured: Boolean(env.vaultKey), entries: listOf(vault), unlockMinutes: UNLOCK_MINUTES });
});

/** Account password → vault token + every saved password (kept only in the page's memory). */
export const unlock = asyncHandler(async (req, res) => {
  requireConfigured();
  const user = await User.findById(req.user._id).select('+password');
  const ok = user && (await user.comparePassword(req.body.password).catch(() => false));
  if (!ok) throw ApiError.badRequest('That is not your Job Tracker login password. Enter the password you use to sign in to this site; the job-board password comes next.'); // not 401: that would sign the page out
  const token = jwt.sign({ sub: String(user._id) }, vaultSecret(), { audience: 'vault', expiresIn: `${UNLOCK_MINUTES}m` });
  const vault = await loadVault(user._id, true);
  const secrets = (vault?.entries || []).map((e) => {
    try { return { _id: e._id, secret: decryptSecret(e, user._id, e._id) }; } catch { return { _id: e._id, secret: null, error: 'Cannot be read (the server key changed). Save it again.' }; }
  });
  res.json({ token, expiresInMinutes: UNLOCK_MINUTES, secrets });
});

export const addEntry = asyncHandler(async (req, res) => {
  requireUnlocked(req);
  const vault = (await loadVault(req.user._id, true)) || new Vault({ user: req.user._id, entries: [] });
  if (vault.entries.length >= MAX_ENTRIES) throw ApiError.badRequest(`At most ${MAX_ENTRIES} saved passwords`);
  const _id = new mongoose.Types.ObjectId();
  vault.entries.push({ _id, label: req.body.label, ...encryptSecret(req.body.secret, req.user._id, _id), updatedAt: new Date() });
  await vault.save();
  res.status(201).json({ entries: listOf(vault) });
});

export const updateEntry = asyncHandler(async (req, res) => {
  requireUnlocked(req);
  assertObjectId(req.params.id);
  const vault = await loadVault(req.user._id, true);
  const entry = vault?.entries.id(req.params.id);
  if (!entry) throw ApiError.notFound('Saved password not found');
  if (req.body.label !== undefined) entry.label = req.body.label;
  if (req.body.secret !== undefined) Object.assign(entry, encryptSecret(req.body.secret, req.user._id, entry._id));
  entry.updatedAt = new Date();
  await vault.save();
  res.json({ entries: listOf(vault) });
});

export const deleteEntry = asyncHandler(async (req, res) => {
  requireUnlocked(req);
  assertObjectId(req.params.id);
  await Vault.updateOne({ user: req.user._id }, { $pull: { entries: { _id: req.params.id } } });
  res.json({ entries: listOf(await loadVault(req.user._id)) });
});

/** Records that a password was copied (shown as "last copied"). */
export const markCopied = asyncHandler(async (req, res) => {
  requireUnlocked(req);
  assertObjectId(req.params.id);
  await Vault.updateOne({ user: req.user._id, 'entries._id': req.params.id }, { $set: { 'entries.$.lastCopiedAt': new Date() } });
  res.json({ ok: true });
});
