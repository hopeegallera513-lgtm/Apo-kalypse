import React, { useEffect, useState } from 'react';
import type { FloatTextItem } from '../game/constants';

type FloatListener = (item: FloatTextItem) => void;

class FloatTextDispatcher {
  private listeners = new Set<FloatListener>();

  public subscribe(fn: FloatListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  public emit(item: FloatTextItem): void {
    for (const listener of this.listeners) {
      try {
        listener(item);
      } catch {
        // Safe guard against listener errors
      }
    }
  }
}

export const floatDispatcher = new FloatTextDispatcher();

const MAX_ACTIVE_FLOATS = 8;
const FLOAT_DURATION_MS = 680;

/**
 * Isolated floating combat damage & notice layer.
 * Eliminates full-app React re-renders during dense combat encounters.
 */
export const FloatingDamageLayer: React.FC = React.memo(() => {
  const [items, setItems] = useState<FloatTextItem[]>([]);

  useEffect(() => {
    const timers = new Set<number>();

    const unsubscribe = floatDispatcher.subscribe((item) => {
      setItems((prev) => {
        // Enforce tight upper cap so mobile GPU/DOM never accumulates layout clutter
        const next = prev.length >= MAX_ACTIVE_FLOATS ? prev.slice(-(MAX_ACTIVE_FLOATS - 1)) : prev;
        return [...next, item];
      });

      const tid = window.setTimeout(() => {
        timers.delete(tid);
        setItems((prev) => prev.filter((f) => f.id !== item.id));
      }, FLOAT_DURATION_MS);
      timers.add(tid);
    });

    return () => {
      unsubscribe();
      for (const tid of timers) {
        clearTimeout(tid);
      }
      timers.clear();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-15 overflow-hidden">
      {items.map((item) => (
        <div
          key={item.id}
          className="animate-float-txt font-display absolute font-extrabold tracking-tight"
          style={{
            left: `${item.x}px`,
            top: `${item.y}px`,
            color: item.color,
            fontSize: `${Math.round(15 * (item.scale ?? 1))}px`,
            textShadow: '0 2px 6px rgba(12, 10, 9, 0.92)',
          }}
        >
          {item.text}
        </div>
      ))}
    </div>
  );
});

FloatingDamageLayer.displayName = 'FloatingDamageLayer';
