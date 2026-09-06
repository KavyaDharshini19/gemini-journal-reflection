/**
 * Cryptographic security utilities for the PIN-protected Hidden Vault.
 * Uses the standard Web Crypto API (SubtleCrypto) to enforce salted SHA-256 hashing.
 * Never stores or transmits plaintext PINs.
 */

export function generateSalt(length = 16): string {
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  // Combines salt and PIN with domain separation
  const data = encoder.encode(`vault_pin:${salt}:${pin}`);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!pin || !salt || !expectedHash) return false;
  const calculatedHash = await hashPin(pin, salt);
  return calculatedHash === expectedHash;
}

export function validatePinFormat(pin: string): { isValid: boolean; error?: string } {
  const trimmed = pin.trim();
  if (!/^\d{4,6}$/.test(trimmed)) {
    return {
      isValid: false,
      error: 'PIN must be between 4 and 6 numeric digits (0-9).',
    };
  }
  return { isValid: true };
}
