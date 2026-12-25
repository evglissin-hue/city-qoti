// Per-player settings: UI scale, reduced motion, the picture's ink. Stored in localStorage behind try/catch so
// the game still works when storage throws (private windows, blocked site data).

export interface UiSettings {
  uiScale: number;
  reducedMotion: boolean;
  /** The evening edition arrives as a line in the feed instead of a card at 21:00. */
  editionInFeed: boolean;
  /**
   * Tea-break mode (`input/teaBreak.ts`): after 90 s without input the camera drifts. On by
   * default; V4C puts the switch in the settings panel.
   */
  teaBreak: boolean;
  /**
   * Frame times from ordinary play go to the builders with the valley (app/frameSampler.ts).
   * On by default; the settings panel has the switch.
   */
  shareFrameTimes: boolean;
  /** How strongly the picture's ink lines are drawn (render/pen.ts), 0 none to 1 as drawn. */
  inkLines: number;
}

/** The ink's three strengths, as Settings offers them. */
export const INK_STRENGTHS = [0, 0.55, 1] as const;

/** The nearest of the ink's strengths. */
export function clampInk(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 1;
  return INK_STRENGTHS.reduce((best, k) => (Math.abs(k - n) < Math.abs(best - n) ? k : best), 1);
}

const KEY = 'qoti.settings.v1';
const DEFAULTS: UiSettings = {
  uiScale: 1,
  reducedMotion: false,
  editionInFeed: false,
  teaBreak: true,
  shareFrameTimes: true,
  inkLines: 1,
};

export function clampScale(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1.4, Math.max(0.8, Math.round(v * 20) / 20));
}

export function loadSettings(): UiSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<UiSettings>;
    return {
      uiScale: clampScale(Number(parsed.uiScale ?? 1)),
      reducedMotion: parsed.reducedMotion === true,
      editionInFeed: parsed.editionInFeed === true,
      teaBreak: parsed.teaBreak !== false,
      shareFrameTimes: parsed.shareFrameTimes !== false,
      inkLines: clampInk(parsed.inkLines),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: UiSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage is optional; the settings still apply for this visit.
  }
  applySettings(s);
}

export function applySettings(s: UiSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--ui-scale', String(clampScale(s.uiScale)));
  root.classList.toggle('reduced-motion', s.reducedMotion);
  // Large interface: the toolbar drops its labels (tooltips keep them) so it still fits.
  root.classList.toggle('ui-large', clampScale(s.uiScale) > 1.15);
}

export function applyStoredSettings(): void {
  applySettings(loadSettings());
}
