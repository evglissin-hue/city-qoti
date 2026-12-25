import type { Session } from '../../app/session';
import { guideCopy } from '../guide';

/**
 * Settings: show or hide the guide for this seat only. Only while the guide is still running. A file of its
 * own because the title's settings show it too, and the title loads nothing of the valley.
 */
export function GuideSetting({ session }: { session: Session }) {
  const g = session.mirror.guide.value;
  if (!g || g.over) return null;
  const on = !g.hidden[session.seat];
  return (
    <label class="check">
      <input
        type="checkbox"
        checked={on}
        data-testid="guide-setting"
        onChange={(e) =>
          session.submit({ t: 'guide.setHidden', on: !(e.target as HTMLInputElement).checked })
        }
      />
      <span>
        {guideCopy.settingsLine}{' '}
        <span class="muted">
          {session.target.mode === 'solo' ? guideCopy.settingsHintSolo : guideCopy.settingsHint}
        </span>
      </span>
    </label>
  );
}
