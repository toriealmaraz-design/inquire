import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/**
 * AES-256-GCM encryption for provider API keys stored in the vault
 * (agent_secrets). Key material comes from the AI_ENCRYPTION_KEY env var:
 * a base64/hex 32-byte secret is used directly; anything else is hashed
 * with SHA-256 so a passphrase also works. Missing key → vault locked:
 * encrypt/decrypt return null and callers report "needs re-entry"
 * instead of crashing. Payload format: v1.<iv>.<ciphertext>.<tag> (base64).
 */
const ALGORITHM = 'aes-256-gcm'

export function getEncryptionKey(): Buffer | null {
  const raw = (process.env.AI_ENCRYPTION_KEY || '').trim()
  if (!raw) return null
  try {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex')
    const decoded = Buffer.from(raw, 'base64')
    if (decoded.length === 32 && decoded.toString('base64') === raw) return decoded
  } catch {
    // fall through to passphrase derivation
  }
  return createHash('sha256').update(raw).digest()
}

export function vaultUnlocked(): boolean {
  return getEncryptionKey() !== null
}

export function encryptSecret(plaintext: string): string | null {
  const key = getEncryptionKey()
  if (!key) return null
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1.${iv.toString('base64')}.${ct.toString('base64')}.${tag.toString('base64')}`
}

export function decryptSecret(payload: string): string | null {
  const key = getEncryptionKey()
  if (!key) return null
  try {
    const parts = (payload || '').split('.')
    if (parts.length !== 4 || parts[0] !== 'v1') return null
    const [, ivB64, ctB64, tagB64] = parts
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64'))
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
