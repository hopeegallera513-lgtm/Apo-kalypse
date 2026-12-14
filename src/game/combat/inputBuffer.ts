export type BufferedActionType = 'attack' | 'dodge' | 'skill1' | 'skill2' | 'ultimate';

export interface BufferedInput {
  action: BufferedActionType;
  timestampMs: number;
  expiresAtMs: number;
}

const DEFAULT_BUFFER_WINDOW_MS = 150;
const DEFAULT_CAPACITY = 16;

/**
 * Pure-TS fixed-capacity ring-buffer for combat input buffering.
 * Zero DOM or React dependencies.
 */
export class InputBuffer {
  private readonly capacity: number;
  private readonly defaultWindowMs: number;
  private readonly buffer: (BufferedInput | undefined)[];
  private head = 0;
  private count = 0;

  constructor(defaultWindowMs = DEFAULT_BUFFER_WINDOW_MS, capacity = DEFAULT_CAPACITY) {
    this.defaultWindowMs = Math.max(0, defaultWindowMs);
    this.capacity = Math.max(1, Math.floor(capacity));
    this.buffer = new Array<BufferedInput | undefined>(this.capacity);
  }

  push(action: BufferedActionType, nowMs: number, windowMs = this.defaultWindowMs): void {
    const entry: BufferedInput = {
      action,
      timestampMs: nowMs,
      expiresAtMs: nowMs + Math.max(0, windowMs),
    };

    if (this.count < this.capacity) {
      const writeIdx = (this.head + this.count) % this.capacity;
      this.buffer[writeIdx] = entry;
      this.count++;
    } else {
      // Overwrite oldest entry when ring buffer is full
      this.buffer[this.head] = entry;
      this.head = (this.head + 1) % this.capacity;
    }
  }

  /**
   * Consumes and returns the oldest non-expired action matching `allowed`,
   * or `null` if none is available.
   */
  consume(allowed: readonly BufferedActionType[], nowMs: number): BufferedActionType | null {
    this.pruneExpired(nowMs);
    if (this.count === 0) return null;

    for (let i = 0; i < this.count; i++) {
      const idx = (this.head + i) % this.capacity;
      const item = this.buffer[idx];
      if (!item) continue;
      if (allowed.includes(item.action)) {
        this.removeAt(i);
        return item.action;
      }
    }
    return null;
  }

  /**
   * Returns the most recent non-expired buffered action without consuming it.
   */
  peekLatest(nowMs: number): BufferedActionType | null {
    this.pruneExpired(nowMs);
    if (this.count === 0) return null;
    const lastIdx = (this.head + this.count - 1) % this.capacity;
    return this.buffer[lastIdx]?.action ?? null;
  }

  get size(): number {
    return this.count;
  }

  clear(): void {
    this.buffer.fill(undefined);
    this.head = 0;
    this.count = 0;
  }

  private pruneExpired(nowMs: number): void {
    let writeOffset = 0;
    for (let i = 0; i < this.count; i++) {
      const readIdx = (this.head + i) % this.capacity;
      const item = this.buffer[readIdx];
      if (item && item.expiresAtMs > nowMs) {
        if (writeOffset !== i) {
          const writeIdx = (this.head + writeOffset) % this.capacity;
          this.buffer[writeIdx] = item;
        }
        writeOffset++;
      }
    }
    for (let i = writeOffset; i < this.count; i++) {
      const clearIdx = (this.head + i) % this.capacity;
      this.buffer[clearIdx] = undefined;
    }
    this.count = writeOffset;
    if (this.count === 0) {
      this.head = 0;
    }
  }

  private removeAt(offset: number): void {
    for (let i = offset; i < this.count - 1; i++) {
      const curr = (this.head + i) % this.capacity;
      const next = (this.head + i + 1) % this.capacity;
      this.buffer[curr] = this.buffer[next];
    }
    const tail = (this.head + this.count - 1) % this.capacity;
    this.buffer[tail] = undefined;
    this.count--;
  }
}
