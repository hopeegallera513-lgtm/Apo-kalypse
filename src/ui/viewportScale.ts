/**
 * Global shortest-side viewport ratio scale controller.
 *
 * All UI panels, icons, gaps, radii, and touch controls derive their physical
 * size from a single uniform scale unit (`--ui-u`) computed from
 * `min(viewportWidth, viewportHeight)`. This locks component shapes and
 * aspect ratios across landscape phones, tablets, and desktop screens.
 */

export const UI_BASE_SHORT_SIDE = 720;
export const UI_SCALE_MIN = 0.56;
export const UI_SCALE_MAX = 1.15;

export const TOUCH_SCALE_MULTIPLIER = 1.48;
export const TOUCH_SCALE_MIN = 0.86;
export const TOUCH_SCALE_MAX = 1.18;

export const UI_HIT_FLOOR_PX = 44;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Pure shortest-side ratio scale normalized so a 720px short side equals 1.0. */
export function computeUiScale(viewportWidth: number, viewportHeight: number): number {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : UI_BASE_SHORT_SIDE;
  const shortest = Math.min(safeW, safeH);
  return clamp(shortest / UI_BASE_SHORT_SIDE, UI_SCALE_MIN, UI_SCALE_MAX);
}

/** Touch control scale derived strictly from the global shortest-side UI scale. */
export function computeTouchScale(uiScale: number): number {
  return clamp(uiScale * TOUCH_SCALE_MULTIPLIER, TOUCH_SCALE_MIN, TOUCH_SCALE_MAX);
}

let cachedUiScale = 1;
let cachedTouchScale = TOUCH_SCALE_MAX;

export function getUiScale(): number {
  return cachedUiScale;
}

export function getTouchScale(): number {
  return cachedTouchScale;
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: UI_BASE_SHORT_SIDE };
  }
  const vv = window.visualViewport;
  if (vv && vv.width > 0 && vv.height > 0) {
    return { width: vv.width, height: vv.height };
  }
  return { width: window.innerWidth, height: window.innerHeight };
}

export function applyViewportUiScale(): void {
  if (typeof document === 'undefined') return;
  const { width, height } = readViewportSize();
  const uiScale = computeUiScale(width, height);
  const touchScale = computeTouchScale(uiScale);

  cachedUiScale = uiScale;
  cachedTouchScale = touchScale;

  const root = document.documentElement.style;
  root.setProperty('--ui-scale', uiScale.toFixed(4));
  root.setProperty('--ui-u', `${uiScale.toFixed(4)}px`);
  root.setProperty('--tc-scale', touchScale.toFixed(4));
  root.setProperty('--tc-u', `${touchScale.toFixed(4)}px`);
  root.setProperty('--ui-hit-min', `${Math.max(UI_HIT_FLOOR_PX, UI_HIT_FLOOR_PX * uiScale).toFixed(2)}px`);
}

let initialized = false;

export function initViewportUiScale(): () => void {
  applyViewportUiScale();
  if (typeof window === 'undefined' || initialized) {
    return () => {};
  }
  initialized = true;

  let rafId = 0;
  const schedule = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      applyViewportUiScale();
    });
  };

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  window.visualViewport?.addEventListener('resize', schedule, { passive: true });

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('orientationchange', schedule);
    window.visualViewport?.removeEventListener('resize', schedule);
    initialized = false;
  };
}
