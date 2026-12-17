import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  LEGACY_SAVE_STRING_PREFIX,
  MigrationResult,
  OfflineSaveState,
  SAVE_STRING_PREFIX,
  validateAndMigrateSave,
} from './saveTypes';
import {
  PreserveLocalPreferences,
  compactSaveState,
  expandCompactSavePayload,
} from './compactSave';

const DEVICE_ID_STORAGE_KEY = 'apokalypse_device_id_v1';

// Deterministic offline key material so exported APO2-/APO1- save strings survive
// full app uninstalls, reinstalls, and device transfers with zero backend/internet.
const APP_CRYPTO_SECRET = 'APO-KALYPSE::KIDAPAWAN-PLAZA::OFFLINE-RECOVERY::V1';
const APP_CRYPTO_SALT = 'APO-KALYPSE-PBKDF2-SALT-V1';
const PBKDF2_ITERATIONS = 100_000;
const IV_BYTE_LENGTH = 12;
const CHECKSUM_BYTE_LENGTH = 32;
const LEGACY_FORMAT_VERSION_BYTE = 1;
const COMPACT_FORMAT_VERSION_BYTE = 2;
const CODEC_RAW_UTF8 = 0;
const CODEC_DEFLATE_RAW = 1;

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

async function readAllStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.length > 0) {
      chunks.push(value);
      total += value.length;
    }
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function tryCompressDeflateRaw(input: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(input);
    await writer.close();
    return await readAllStreamBytes(cs.readable);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(input: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('This browser cannot decompress APO2 save strings (missing DecompressionStream).');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(input);
  await writer.close();
  return readAllStreamBytes(ds.readable);
}

/**
 * Extracts a single compact APO2-... or legacy APO1-... save string from either a raw pasted key
 * or a full exported .txt backup file containing header lines.
 */
export function extractSaveStringFromText(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Please paste a Recovery Save String or import a backup file.');
  }
  const v2Match = trimmed.match(/APO2-[A-Za-z0-9_-]+/);
  if (v2Match) {
    return v2Match[0];
  }
  const v1Match = trimmed.match(/APO1-[A-Za-z0-9_-]+/);
  if (v1Match) {
    return v1Match[0];
  }
  return trimmed.replace(/\s+/g, '');
}

/**
 * Serializes, delta-compacts, compresses (deflate-raw), and AES-256-GCM encrypts
 * the OfflineSaveState (excluding local audio/graphics settings) into a short
 * `APO2-[Base64URL(codecByte + iv + AES-GCM ciphertext+tag)]` string.
 */
export async function encodeSaveString(state: OfflineSaveState): Promise<string> {
  const subtle = getSubtleCrypto();
  const key = await getDerivedAesKey();
  const encoder = new TextEncoder();

  const compact = compactSaveState(state);
  const rawUtf8 = encoder.encode(JSON.stringify(compact));
  const rawBytes = new Uint8Array(new ArrayBuffer(rawUtf8.length));
  rawBytes.set(rawUtf8);

  const compressed = await tryCompressDeflateRaw(rawBytes);
  const useDeflate = compressed !== null && compressed.length < rawBytes.length;
  const codecByte = useDeflate ? CODEC_DEFLATE_RAW : CODEC_RAW_UTF8;
  const plaintext = useDeflate ? compressed : rawBytes;

  const iv = new Uint8Array(new ArrayBuffer(IV_BYTE_LENGTH));
  globalThis.crypto.getRandomValues(iv);
  const aad = new Uint8Array(new ArrayBuffer(2));
  aad[0] = COMPACT_FORMAT_VERSION_BYTE;
  aad[1] = codecByte;

  const ciphertextBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    key,
    plaintext
  );
  const ciphertext = new Uint8Array(ciphertextBuf);

  const packet = new Uint8Array(1 + iv.length + ciphertext.length);
  packet[0] = codecByte;
  packet.set(iv, 1);
  packet.set(ciphertext, 1 + iv.length);

  return `${SAVE_STRING_PREFIX}${bytesToBase64Url(packet)}`;
}

async function decodeLegacyV1SaveString(
  encodedBody: string,
  fallbackDeviceId: string
): Promise<MigrationResult> {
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
  if (formatVersion !== LEGACY_FORMAT_VERSION_BYTE) {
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

async function decodeCompactV2SaveString(
  encodedBody: string,
  fallbackDeviceId: string,
  preservePreferences?: PreserveLocalPreferences
): Promise<MigrationResult> {
  let packet: Uint8Array<ArrayBuffer>;
  try {
    packet = base64UrlToBytes(encodedBody);
  } catch {
    throw new Error('Save string contains invalid Base64 characters.');
  }

  // Minimum: 1 (codec) + 12 (iv) + 16 (GCM auth tag) = 29 bytes
  const minBytes = 1 + IV_BYTE_LENGTH + 16;
  if (packet.length < minBytes) {
    throw new Error('Save string is truncated or corrupted.');
  }

  const codecByte = packet[0];
  if (codecByte !== CODEC_RAW_UTF8 && codecByte !== CODEC_DEFLATE_RAW) {
    throw new Error(`Unsupported compact recovery codec v${codecByte}.`);
  }

  const iv = packet.subarray(1, 1 + IV_BYTE_LENGTH);
  const ciphertext = packet.subarray(1 + IV_BYTE_LENGTH);
  const aad = new Uint8Array(new ArrayBuffer(2));
  aad[0] = COMPACT_FORMAT_VERSION_BYTE;
  aad[1] = codecByte;

  const subtle = getSubtleCrypto();
  const key = await getDerivedAesKey();
  let decryptedBuf: ArrayBuffer;
  try {
    decryptedBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      key,
      ciphertext
    );
  } catch {
    throw new Error(
      'Checksum verification failed (AES-GCM authentication mismatch). The save string may be corrupted, incomplete, or manually altered.'
    );
  }

  const decryptedBytes = new Uint8Array(new ArrayBuffer(decryptedBuf.byteLength));
  decryptedBytes.set(new Uint8Array(decryptedBuf));

  let payloadBytes = decryptedBytes;
  if (codecByte === CODEC_DEFLATE_RAW) {
    try {
      payloadBytes = await decompressDeflateRaw(decryptedBytes);
    } catch {
      throw new Error('Save string decompression failed. The payload may be corrupted.');
    }
  }

  const jsonText = new TextDecoder().decode(payloadBytes);
  let compactRaw: unknown;
  try {
    compactRaw = JSON.parse(jsonText);
  } catch {
    throw new Error('Save data is not valid JSON.');
  }

  const expanded = expandCompactSavePayload(compactRaw, fallbackDeviceId, preservePreferences);
  return validateAndMigrateSave(expanded, fallbackDeviceId);
}

/**
 * Decrypts either a short `APO2-...` or legacy `APO1-...` save string, verifies its
 * cryptographic integrity tag/checksum, decompresses if needed, and runs version migration.
 */
export async function decodeSaveString(
  rawInput: string,
  fallbackDeviceId = '',
  preservePreferences?: PreserveLocalPreferences
): Promise<MigrationResult> {
  const token = extractSaveStringFromText(rawInput);
  if (token.startsWith(SAVE_STRING_PREFIX)) {
    const encodedBody = token.slice(SAVE_STRING_PREFIX.length);
    if (!encodedBody) {
      throw new Error('Save string is empty after prefix.');
    }
    return decodeCompactV2SaveString(encodedBody, fallbackDeviceId, preservePreferences);
  }

  if (token.startsWith(LEGACY_SAVE_STRING_PREFIX)) {
    const encodedBody = token.slice(LEGACY_SAVE_STRING_PREFIX.length);
    if (!encodedBody) {
      throw new Error('Save string is empty after prefix.');
    }
    return decodeLegacyV1SaveString(encodedBody, fallbackDeviceId);
  }

  throw new Error(
    `Invalid save string format: expected "${SAVE_STRING_PREFIX}..." or "${LEGACY_SAVE_STRING_PREFIX}..." prefix.`
  );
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
    '# Paste the APO2-... (or legacy APO1-...) line below (or import this .txt file) in Settings -> Data Management.',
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
