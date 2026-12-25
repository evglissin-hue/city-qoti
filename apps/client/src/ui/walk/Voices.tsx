// The voices of an evening walk: a bubble over somebody who has a word for you as you pass, one at a time,
// and over whoever came along. They hang over the heads they belong to, and move by hand each frame.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { myWalk } from '../../app/stroll';
import { COMPANY, greetingOf, pickBy } from './voices';

interface Said {
  id: number;
  name: string;
  text: string;
  until: number;
}

/** Hearts from which somebody stops you with a word, and how near you have to come (tiles). */
const FRIEND_HEARTS = 4;
const NEAR = 1.7;
/** Seconds a line stays up, and between one passer-by's and the next. */
const STAYS = 4.2;
const APART = 5;

export function StrollVoices({ session }: { session: Session }) {
  const [said, setSaid] = useState<Said | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const spoken = useRef({ met: new Set<number>(), quiet: 0, notices: -1, off: false, sat: false });
  const now = useRef<Said | null>(null);
  now.current = said;

  useEffect(() => {
    let raf = 0;
    let looked = 0;
    const m = session.mirror;
    const say = (id: number, text: string, t: number): void => {
      const r = m.residents.get(id);
      if (!r) return;
      spoken.current.quiet = t + (STAYS + APART) * 1000;
      setSaid({ id, name: r.given, text, until: t + STAYS * 1000 });
    };
    const step = (t: number): void => {
      raf = requestAnimationFrame(step);
      const w = myWalk(session);
      const r = session.renderer;
      if (!w || !r || r.strolling < 0.9) return;
      const s = now.current;
      if (s && t > s.until) setSaid(null);
      const node = el.current;
      if (s && node) {
        const at = r.headOf(s.id);
        const p = at && r.project(at.x, at.y, at.z);
        node.style.visibility = p?.onScreen ? '' : 'hidden';
        if (p) {
          const half = node.offsetWidth / 2 + 10;
          const x = Math.max(half, Math.min(innerWidth - half, p.x));
          node.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(node.offsetHeight + 12, p.y).toFixed(1)}px) translate(-50%, -100%)`;
        }
      }
      if (t - looked < 200) return;
      looked = t;
      const k = spoken.current;
      const day = w.day;
      const friend = w.companion;
      const list = m.walk.value?.noticed.filter((n) => n.day === day) ?? [];
      if (friend !== undefined) {
        if (!k.off) {
          k.off = true;
          k.notices = list.length;
          say(friend, COMPANY.off[pickBy(COMPANY.off.length, friend, day)]!, t);
          return;
        }
        if (w.stage === 'sat' && !k.sat && m.tick.value > w.sat + 8) {
          k.sat = true;
          say(friend, COMPANY.sat[pickBy(COMPANY.sat.length, friend, day)]!, t);
          return;
        }
        if (list.length > k.notices) {
          const last = list[list.length - 1]!;
          k.notices = list.length;
          // What they point at is said as they would say it; what you find, they have a word for.
          if (last.by === -1) say(friend, last.text, t);
          else say(friend, COMPANY.noticed[pickBy(COMPANY.noticed.length, last.id, day)]!, t);
          return;
        }
      }
      if (t < k.quiet || w.stage !== 'out') return;
      const met = r.nearWalk(NEAR).find((id) => {
        const who = m.residents.get(id);
        return who && who.stage !== 'child' && who.bond >= FRIEND_HEARTS && id !== friend && !k.met.has(id);
      });
      if (met === undefined) return;
      k.met.add(met);
      say(met, greetingOf(m.residents.get(met)!, day), t);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!said) return null;
  return (
    <div ref={el} class="stroll-voice" data-testid="stroll-voice" key={`${said.id}:${said.text}`}>
      <b>{said.name}</b>
      <span>{said.text}</span>
    </div>
  );
}
