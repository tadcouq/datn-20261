import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Plain Uint8Array copies: Prisma Bytes columns reject Buffers backed by a shared pool. */
export interface EncryptedKey {
  ciphertext: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  tag: Uint8Array<ArrayBuffer>;
}

/** AES-256-GCM for BYOK API keys. The owner id is bound as AAD so a row copied to another user fails to decrypt. */
export class KeyCipher {
  private readonly key: Buffer;

  constructor(base64Key: string) {
    this.key = Buffer.from(base64Key, 'base64');
    if (this.key.length !== 32) throw new Error('AI key encryption key must be 32 bytes');
  }

  encrypt(plaintext: string, ownerId: string): EncryptedKey {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(ownerId, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return { ciphertext: Uint8Array.from(ciphertext), iv: Uint8Array.from(iv), tag: Uint8Array.from(cipher.getAuthTag()) };
  }

  decrypt(encrypted: { ciphertext: Uint8Array; iv: Uint8Array; tag: Uint8Array }, ownerId: string): string {
    const decipher = createDecipheriv('aes-256-gcm', this.key, encrypted.iv);
    decipher.setAAD(Buffer.from(ownerId, 'utf8'));
    decipher.setAuthTag(encrypted.tag);
    return Buffer.concat([decipher.update(encrypted.ciphertext), decipher.final()]).toString('utf8');
  }
}

export function last4(apiKey: string): string {
  return apiKey.slice(-4);
}
