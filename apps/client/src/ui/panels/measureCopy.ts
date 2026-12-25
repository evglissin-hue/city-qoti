// The words of "Measure this laptop" (Measure.tsx). Apart from it, because Settings shows three of them on the
// title too, and the panel brings the renderer along.
export const MEASURE_COPY = {
  heading: 'Measure this laptop',
  settingsHint:
    'Times every picture preset here and in two showcase towns, so the art knows what this laptop can carry.',
  settingsButton: 'Measure this laptop',
  confirm: (minutes: string) =>
    `Eighteen short runs: every preset by day and Medium and High by lamplight, in this valley, then in a showcase village and a showcase town. It takes ${minutes}. Plug the laptop in, close everything else and leave the mouse be; the valley comes back exactly as it was.`,
  start: 'Start measuring',
  notNow: 'Not now',
  ready: 'Getting ready',
  loading: (scene: string) => `Setting out the ${scene.toLowerCase()}`,
  measuring: (scene: string, preset: string, night: boolean) =>
    `${scene}, ${preset}${night ? ', at night' : ''}`,
  restoring: 'Putting your valley back',
  stepOf: (step: number, total: number) => `${step} of ${total}`,
  stopHint: 'Esc stops it at once.',
  stop: 'Stop',
  done: 'Done. Your valley is back as it was.',
  doneOdd: 'Done. Your valley is back, though its counts disagree with before; a reload will settle it.',
  stopped: 'Stopped. Your valley is back as it was.',
  failed: (why: string) => `The measuring tripped over something (${why}). Your valley is back as it was.`,
  saving: 'Keeping it with the valley.',
  savedOnline: 'Kept with the valley, for both of you to see.',
  savedSolo: 'Kept on this device, with the valley.',
  saveFailed: 'Could not keep it with the valley this time. Copy still works.',
  copy: 'Copy as Markdown',
  copied: 'Copied',
  copyFailed: 'The clipboard said no',
  kept: 'Kept runs',
  keptNone: 'Nothing kept yet.',
  keptFailed: 'Could not fetch the kept runs just now.',
  close: 'Close',
} as const;
