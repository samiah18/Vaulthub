
import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptDocument,
  decryptDocument,
  computeSha256,
} from '../src/utils/crypto';

describe('VaultHub AES-256-GCM Security Tests', () => {
  const originalPlaintext = Buffer.from(
    'VaultHub automated encryption and integrity test.',
    'utf-8'
  );

  it('should decrypt the original document successfully', () => {
    const encrypted = encryptDocument(originalPlaintext);

    const decrypted = decryptDocument(
      encrypted.ciphertextBase64,
      encrypted.ivHex,
      encrypted.tagHex
    );

    assert.deepEqual(decrypted, originalPlaintext);
    assert.equal(
      computeSha256(decrypted),
      encrypted.checksumSha256
    );

    console.log('PASS: Original document decrypted and checksum matched.');
  });

  it('should reject ciphertext that has been modified', () => {
    const encrypted = encryptDocument(originalPlaintext);

    const tamperedCiphertext = Buffer.from(
      encrypted.ciphertextBase64,
      'base64'
    );

    assert.ok(tamperedCiphertext.length > 0);

    // Modify one byte in memory only.
    tamperedCiphertext[0] ^= 0xff;

    assert.throws(() => {
      decryptDocument(
        tamperedCiphertext,
        encrypted.ivHex,
        encrypted.tagHex
      );
    });

    console.log('PASS: Modified ciphertext was rejected.');
  });

  it('should reject a modified authentication tag', () => {
    const encrypted = encryptDocument(originalPlaintext);

    const tamperedTag = Buffer.from(encrypted.tagHex, 'hex');

    assert.ok(tamperedTag.length > 0);

    // Modify one byte in the authentication tag.
    tamperedTag[0] ^= 0xff;

    assert.throws(() => {
      decryptDocument(
        encrypted.ciphertextBase64,
        encrypted.ivHex,
        tamperedTag.toString('hex')
      );
    });

    console.log('PASS: Modified authentication tag was rejected.');
  });
});
