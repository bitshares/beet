/**
 * @file TOTP deeplink encryption - XChaCha20-Poly1305 + SHA-256 KDF,
 *
 * ## Why this design
 *
 * TOTP deeplink payloads are transient: the passcode used to encrypt them
 * expires within 60 seconds to 10 minutes. Memory-hard key derivation
 * (Argon2id) provides no meaningful security benefit for data with such a
 * short lifespan, while being slow and hard for third-party apps to produce.
 * A single SHA-256 hash of the passcode is used instead, with
 * XChaCha20-Poly1305 for authenticated encryption.
 *
 *
 * ## Wire format (v1)
 *
 * ```
 * Base64( version(1) | nonce(24) | ciphertext_with_tag )
 * ```
 *
 * The leading version byte (0x01) allows future cryptographic upgrades; any
 * other version is rejected.
 *
 * @module totp-crypto
 */

import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes, utf8ToBytes, bytesToUtf8 } from '@noble/ciphers/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';

/** @type {number} Wire format version byte. */
const VERSION_BYTE = 0x01;

/** @type {number} XChaCha20 nonce length in bytes (192 bits). */
const NONCE_LENGTH = 24;

/** @type {number} Poly1305 authentication tag length in bytes. */
const TAG_LENGTH = 16;

/** @type {number} Minimum valid v1 ciphertext length (version + nonce + tag). */
const MIN_CIPHERTEXT_LENGTH = 1 + NONCE_LENGTH + TAG_LENGTH;

/**
 * Convert raw bytes to a Base64 string.
 * @param {Uint8Array} bytes
 * @returns {string}
 * @private
 */
function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

/**
 * Convert a Base64 string to raw bytes. Throws on invalid Base64.
 * @param {string} base64
 * @returns {Uint8Array}
 * @private
 */
function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

/**
 * Derive a 32-byte encryption key from a TOTP passcode.
 *
 * @param {string} code - The TOTP passcode.
 * @returns {Uint8Array} A 32-byte key suitable for XChaCha20-Poly1305.
 * @private
 */
function deriveKey(code) {
    return sha256(utf8ToBytes(code));
}

/**
 * Encrypts a plaintext payload using a TOTP passcode.
 *
 * @param {string} plaintext - The data to encrypt (typically a JSON string).
 * @param {string} code - The TOTP passcode to derive the key from.
 * @returns {string} Base64-encoded ciphertext in v1 wire format.
 * @throws {Error} If the plaintext or code is missing.
 */
export function encryptTOTP(plaintext, code) {
    if (typeof plaintext !== 'string' || !plaintext) {
        throw new Error('Plaintext must be a non-empty string');
    }
    if (typeof code !== 'string' || !code) {
        throw new Error('TOTP code must be a non-empty string');
    }

    const key = deriveKey(code);
    let ciphertext;
    try {
        const nonce = randomBytes(NONCE_LENGTH);
        ciphertext = xchacha20poly1305(key, nonce).encrypt(
            utf8ToBytes(plaintext)
        );

        const output = new Uint8Array(1 + NONCE_LENGTH + ciphertext.length);
        output[0] = VERSION_BYTE;
        output.set(nonce, 1);
        output.set(ciphertext, 1 + NONCE_LENGTH);

        return bytesToBase64(output);
    } finally {
        key.fill(0);
    }
}

/**
 * Decrypts a TOTP deeplink payload.
 *
 * Only the authenticated v1 format is accepted:
 *   Base64(version | nonce | XChaCha20-Poly1305 ciphertext)
 *
 * @param {string} ciphertextBase64 - The Base64 payload from the deeplink.
 * @param {string} code - The TOTP passcode.
 * @returns {string} Decrypted plaintext.
 * @throws {Error} If the payload is invalid, tampered with, or the code is wrong.
 */
export function decryptTOTP(ciphertextBase64, code) {
    if (typeof ciphertextBase64 !== 'string' || !ciphertextBase64) {
        throw new Error('Ciphertext must be a non-empty string');
    }
    if (typeof code !== 'string' || !code) {
        throw new Error('TOTP code must be a non-empty string');
    }

    let bytes;
    try {
        bytes = base64ToBytes(ciphertextBase64);
    } catch (error) {
        throw new Error('Invalid TOTP payload encoding');
    }

    if (bytes.length < MIN_CIPHERTEXT_LENGTH) {
        throw new Error('TOTP ciphertext too short');
    }

    if (bytes[0] !== VERSION_BYTE) {
        throw new Error(
            `Unsupported TOTP crypto version: 0x${bytes[0].toString(16).padStart(2, '0')}`
        );
    }

    const nonce = bytes.subarray(1, 1 + NONCE_LENGTH);
    const ciphertext = bytes.subarray(1 + NONCE_LENGTH);

    const key = deriveKey(code);
    let plaintext;
    try {
        plaintext = xchacha20poly1305(key, nonce).decrypt(ciphertext);
    } catch (error) {
        throw new Error('TOTP decryption failed: wrong code or tampered payload');
    } finally {
        key.fill(0);
    }

    return bytesToUtf8(plaintext);
}
