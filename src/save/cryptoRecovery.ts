import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  MigrationResult,
  OfflineSaveState,
  SAVE_STRING_PREFIX,
  SAVE_VERSION,
  validateAndMigrateSave,
} from './saveTypes';

const DEVICE_ID_STORAGE_KEY = 'apokalypse_device_id_v1';

// Deterministic offline key material so exported APO1-... save strings survive
// full app uninstalls, reinstalls, and device transfers with zero backend/internet.
const APP_CRYPTO_SECRET = 'APO-KALYPSE::KIDAPAWAN-PLAZA::OFFLINE-RECOVERY::V1';
const APP_CRYPTO_SALT = 'APO-KALYPSE-PBKDF2-SALT-V1';
const PBKDF2_ITERATIONS = 100_000;
const IV_BYTE_LENGTH = 12;
const CHECKSUM_BYTE_LENGTH = 32;
const FORMAT_VERSION_BYTE = 1;

let cachedDeviceId: string | null = null;
let cachedAesKeyPromise: Promise<CryptoKey> | null = null;

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is unavailable in this environment.');
  }
  return subtle;
}

function generateFallbackUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Retrieves the persistent hardware Device ID via @capacitor/device on native Android/iOS,
 * falling back to a locally persisted UUID v4 in standard web browsers.
 */
export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;

  // 1. On native Android/iOS, retrieve persistent hardware ID via @capacitor/device
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await Device.getId();
      if (info?.identifier && info.identifier.trim().length > 0) {
        cachedDeviceId = info.identifier.trim();
        try {
          globalThis.localStorage?.setItem(DEVICE_ID_STORAGE_KEY, cachedDeviceId);
        } catch {
          // Ignore storage quota / private mode errors
        }
        return cachedDeviceId;
      }
    } catch {
      // Fall through to localStorage UUID
    }
  }

  // 2. Fallback to locally persisted UUID
  try {
    const existing = globalThis.localStorage?.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim().length > 0) {
      cachedDeviceId = existing.trim();
      return cachedDeviceId;
    }
  } catch {
    // Ignore storage access errors
  }

  const freshId = generateFallbackUuid();
  cachedDeviceId = freshId;
  try {
    globalThis.localStorage?.setItem(DEVICE_ID_STORAGE_KEY, freshId);
  } catch {
    // Ignore storage access errors
  }
  return freshId;
}

/** Test helper to reset in-memory Device ID cache. */
export function resetDeviceIdCacheForTests(): void {
  cachedDeviceId = null;
}

async function getDerivedAesKey(): Promise<CryptoKey> {
  if (!cachedAesKeyPromise) {
    cachedAesKeyPromise = (async () => {
      const subtle = getSubtleCrypto();
      const encoder = new TextEncoder();
      const keyMaterial = await subtle.importKey(
        'raw',
        encoder.encode(APP_CRYPTO_SECRET),
        'PBKDF2',
        false,
        ['deriveKey']
      );
      return subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: encoder.encode(APP_CRYPTO_SALT),
          iterations: PBKDF2_ITERATIONS,
          hash: 'SHA-256',
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    })();
  }
  return cachedAesKeyPromise;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  const b64 =
    typeof globalThis.btoa === 'function'
      ? globalThis.btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(padded);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  const buf = Buffer.from(padded, 'base64');
  const out = new Uint8Array(new ArrayBuffer(buf.length));
  out.set(buf);
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * Extracts a single compact APO1-... save string from either a raw pasted key
 * or a full exported .txt backup file containing header lines.
 */
export function extractSaveStringFromText(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Please paste a Recovery Save String or import a backup file.');
  }
  const match = trimmed.match(/APO1-[A-Za-z0-9_-]+/);
  if (match) {
    return match[0];
  }
  return trimmed.replace(/\s+/g, '');
}

/**
 * Serializes and encrypts the full OfflineSaveState (including saveVersion,
 * lastUpdated UTC timestamp, and deviceId) into a compact tamper-resistant
 * `APO1-[Base64URL(formatByte + iv + AES-GCM ciphertext + SHA-256 checksum)]` string.
 */
export async function encodeSaveString(state: OfflineSaveState): Promise<string> {
  const subtle = getSubtleCrypto();
  const key = await getDerivedAesKey();
  const encoder = new TextEncoder();

  const payload = encoder.encode(
    JSON.stringify({
      ...state,
      saveVersion: state.saveVersion ?? SAVE_VERSION,
      lastUpdated: state.lastUpdated || new Date().toISOString(),
    })
  );

  const iv = new Uint8Array(IV_BYTE_LENGTH);
  globalThis.crypto.getRandomValues(iv);

  const ciphertextBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
  const ciphertext = new Uint8Array(ciphertextBuf);

  // Body covered by SHA-256 checksum: [formatVersionByte(1) | iv(12) | ciphertext+tag]
  const body = new Uint8Array(1 + iv.length + ciphertext.length);
  body[0] = FORMAT_VERSION_BYTE;
  body.set(iv, 1);
  body.set(ciphertext, 1 + iv.length);

  const checksumBuf = await subtle.digest('SHA-256', body);
  const checksum = new Uint8Array(checksumBuf);

  const packet = new Uint8Array(body.length + checksum.length);
  packet.set(body, 0);
  packet.set(checksum, body.length);

  return `${SAVE_STRING_PREFIX}${bytesToBase64Url(packet)}`;
}

/**
 * Decrypts an `APO1-...` save string, verifies its SHA-256 integrity checksum
 * and AES-GCM authentication tag, and runs version migration if needed.
 */
export async function decodeSaveString(
  rawInput: string,
  fallbackDeviceId = ''
): Promise<MigrationResult> {
  const token = extractSaveStringFromText(rawInput);
  if (!token.startsWith(SAVE_STRING_PREFIX)) {
    throw new Error(`Invalid save string format: expected "${SAVE_STRING_PREFIX}..." prefix.`);
  }

  const encodedBody = token.slice(SAVE_STRING_PREFIX.length);
  if (!encodedBody) {
    throw new Error('Save string is empty after prefix.');
  }

  let packet: Uint8Array<ArrayBuffer>;
  try {
    packet = base64UrlToBytes(encodedBody);
  } catch {
    throw new Error('Save string contains invalid Base64 characters.');
  }

  // Minimum: 1 (format) + 12 (iv) + 16 (GCM auth tag) + 32 (SHA-256) = 61 bytes
  const minBytes = 1 + IV_BYTE_LENGTH + 16 + CHECKSUM_BYTE_LENGTH;
  if (packet.length < minBytes) {
    throw new Error('Save string is truncated or corrupted.');
  }

  const body = packet.subarray(0, packet.length - CHECKSUM_BYTE_LENGTH);
  const embeddedChecksum = packet.subarray(packet.length - CHECKSUM_BYTE_LENGTH);

  const subtle = getSubtleCrypto();
  const computedChecksumBuf = await subtle.digest('SHA-256', body);
  const computedChecksum = new Uint8Array(computedChecksumBuf);

  if (!constantTimeEqual(computedChecksum, embeddedChecksum)) {
    throw new Error(
      'Checksum verification failed (SHA-256 mismatch). The save string may be corrupted, incomplete, or manually altered.'
    );
  }

  const formatVersion = body[0];
  if (formatVersion !== FORMAT_VERSION_BYTE) {
    throw new Error(`Unsupported recovery envelope format v${formatVersion}.`);
  }

  const iv = body.subarray(1, 1 + IV_BYTE_LENGTH);
  const ciphertext = body.subarray(1 + IV_BYTE_LENGTH);

  const key = await getDerivedAesKey();
  let plaintextBuf: ArrayBuffer;
  try {
    plaintextBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  } catch {
    throw new Error('Failed to decrypt save string. The payload failed authentication.');
  }

  const jsonText = new TextDecoder().decode(plaintextBuf);
  return validateAndMigrateSave(jsonText, fallbackDeviceId);
}

export interface ExportBackupResult {
  method: 'native_share' | 'native_file' | 'web_download';
  filename: string;
  uri?: string;
}

export function formatBackupFileContents(
  saveString: string,
  deviceId: string,
  state: OfflineSaveState
): string {
  const level = Math.max(state.rpg.masteryRank ?? 1, state.rpg.charLevel ?? 1, state.rpg.fountainStatueLevel ?? 1);
  return [
    '# APO-KALYPSE OFFLINE BACKUP',
    `# Exported (UTC): ${new Date().toISOString()}`,
    `# Save Version: v${state.saveVersion}`,
    `# Device ID: ${deviceId}`,
    `# Progress: Level ${level} | Wave ${state.currentWave} (Best ${state.bestWave}) | Servants ${state.unlockedServants.length}`,
    '# Keep this file safe outside the app folder before uninstalling.',
    '# Paste the APO1-... line below (or import this .txt file) in Settings -> Data Management.',
    '',
    saveString,
    '',
  ].join('\n');
}

/**
 * Exports the recovery backup `.txt` file using Capacitor Filesystem + Share on Android/iOS,
 * or standard browser Blob file download on web.
 */
export async function exportBackupFile(
  saveString: string,
  deviceId: string,
  state: OfflineSaveState
): Promise<ExportBackupResult> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `apokalypse-backup-${dateStamp}.txt`;
  const contents = formatBackupFileContents(saveString, deviceId, state);

  if (Capacitor.isNativePlatform()) {
    try {
      const writeResult = await Filesystem.writeFile({
        path: filename,
        data: contents,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      try {
        await Share.share({
          title: 'Apo-kalypse Offline Backup',
          text: 'Save this Apo-kalypse backup file outside the app folder so you can restore after reinstalling.',
          url: writeResult.uri,
          dialogTitle: 'Export Apo-kalypse Backup (.txt)',
        });
        return { method: 'native_share', filename, uri: writeResult.uri };
      } catch {
        return { method: 'native_file', filename, uri: writeResult.uri };
      }
    } catch {
      // Fallback to Cache directory + Share if Documents write is restricted on scoped storage
      const cacheResult = await Filesystem.writeFile({
        path: filename,
        data: contents,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'Apo-kalypse Offline Backup',
        text: saveString,
        url: cacheResult.uri,
        dialogTitle: 'Export Apo-kalypse Backup (.txt)',
      });
      return { method: 'native_share', filename, uri: cacheResult.uri };
    }
  }

  // Standard web download
  const blob = new Blob([contents], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { method: 'web_download', filename };
}
