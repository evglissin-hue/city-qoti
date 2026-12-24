// A move on the page's sketch map. Foretold: the ground as it lies, with what will change ringed and staked.
// Done: the ground as it lies now drawn on tracing paper over the ground as it lay, with the paper's edge to
// take hold of.
import type { WildPower } from '@qoti/sim';
import { useMemo, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { hash2 } from '../../render/coords';
import {
  outline,
  roofs,
  SHEET_H,
  SHEET_W,
  sheetOf,
  ways,
  type Sheet as SheetData,
  type SheetTile,
} from './sheet';
import type { Turn } from './words';

export function Sheet({ session, move }: { session: Session; move: Turn }) {
  const m = session.mirror;
  // (The map moves under it only on the night, when the move itself changes.)
  const now = useMemo(() => sheetOf(m, move, false), [m, move.tile, move.standing]);
  const then = useMemo(
    () => (move.was ? sheetOf(m, move, true) : null),
    [m, move.tile, move.standing, move.was],
  );
  const [lifted, setLifted] = useState(50);
  if (!then)
    return (
      <figure class="turn-sheet">
        <Drawing sheet={now} marks={move} />
      </figure>
    );
  return (
    <figure class="turn-sheet two" style={{ '--at': `${lifted}%` }}>
      <Drawing sheet={then} />
      <div class="turn-over">
        <Drawing sheet={now} marks={move} done />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={lifted}
        aria-label="How far the new map is laid over the old one"
        data-testid={`turn-lift-${move.power}`}
        onInput={(e) => setLifted(Number((e.currentTarget as HTMLInputElement).value))}
      />
      <figcaption>
        <span>As it lay</span>
        <span>As it lies</span>
      </figcaption>
    </figure>
  );
}

function Drawing({ sheet, marks, done }: { sheet: SheetData; marks?: Turn; done?: boolean }) {
  const d = useMemo(() => drawn(sheet), [sheet]);
  const mine = marks ? new Set(marks.tiles) : null;
  const ring = mine ? outline(sheet, (t) => mine.has(t.tile), 0.42) : '';
  return (
    <svg viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} class="turn-map" aria-hidden="true">
      <rect class="m-grass" width={SHEET_W} height={SHEET_H} />
      <path class="m-meadow" d={d.meadow} />
      <path class="m-wood" d={d.wood} />
      <path class="m-field" d={d.field} />
      <path class="m-furrow" d={d.furrows} />
      <path class="m-rock" d={d.rock} />
      <path class="m-sand" d={d.sand} />
      <path class="m-water" d={d.water} />
      <path class="m-current" d={d.current} />
      <path class="m-lane-ink" d={d.ways.lane} />
      <path class="m-lane" d={d.ways.lane} />
      <path class="m-path" d={d.ways.path} />
      {marks && !done && <path class={`m-ring ${marks.gift ? 'gift' : 'takes'}`} d={ring} />}
      {d.trees.map((t) => (
        <g key={t.tile} transform={`translate(${t.px} ${t.pz})`}>
          <circle class="m-tree" r={t.r} />
          <path
            class="m-lit"
            d={`M${-t.r * 0.5} ${-t.r * 0.1}q${t.r * 0.1} ${-t.r * 0.5} ${t.r * 0.6} ${-t.r * 0.5}`}
          />
        </g>
      ))}
      {d.roofs.map((r) => (
        <g key={r.id}>
          <rect
            class="m-roof"
            x={r.x + 0.08}
            y={r.z + 0.08}
            width={r.w - 0.16}
            height={r.d - 0.16}
            rx="0.14"
          />
          <path
            class="m-ridge"
            d={
              r.w >= r.d
                ? `M${r.x + 0.4} ${r.z + r.d / 2}h${r.w - 0.8}`
                : `M${r.x + r.w / 2} ${r.z + 0.4}v${r.d - 0.8}`
            }
          />
        </g>
      ))}
      {marks && done && <path class="m-ring made" d={ring} />}
      {marks && <Flag sheet={sheet} tile={marks.tile} power={marks.power} />}
    </svg>
  );
}

/** A pin where it is marked, in whoever's color it is. */
function Flag({ sheet, tile, power }: { sheet: SheetData; tile: number; power: WildPower }) {
  const t = sheet.tiles.find((x) => x.tile === tile);
  if (!t) return null;
  return (
    <g class={`m-pin of-${power}`} transform={`translate(${t.x + 0.5} ${t.z + 0.5})`}>
      <path class="m-stem" d="M0 0v-1.5" />
      <circle class="m-head" cy="-1.75" r="0.42" />
    </g>
  );
}

/** Everything on a sheet but the marks, as paths. */
function drawn(sheet: SheetData) {
  const of = (g: SheetTile['ground']) => outline(sheet, (t) => t.ground === g);
  const trees = sheet.tiles
    .filter((t) => t.tree)
    .map((t) => ({
      tile: t.tile,
      px: t.x + 0.5 + (hash2(t.tile, 3) - 0.5) * 0.5,
      pz: t.z + 0.5 + (hash2(t.tile, 5) - 0.5) * 0.5,
      r: [0, 0.2, 0.3, 0.44, 0.56][t.tree]! * (0.88 + hash2(t.tile, 7) * 0.24),
    }));
  const furrows = sheet.tiles
    .filter((t) => t.ground === 'field')
    .map((t) => `M${t.x + 0.12} ${t.z + 0.3}h.76M${t.x + 0.12} ${t.z + 0.72}h.76`)
    .join('');
  const current = sheet.tiles
    .filter((t) => t.ground === 'water' && hash2(t.tile, 11) < 0.42)
    .map((t) => {
      const x = t.x + 0.2 + hash2(t.tile, 13) * 0.3;
      const z = t.z + 0.3 + hash2(t.tile, 17) * 0.4;
      return `M${x.toFixed(2)} ${z.toFixed(2)}q.18-.14.34 0t.34 0`;
    })
    .join('');
  return {
    meadow: of('meadow'),
    wood: of('wood'),
    field: of('field'),
    rock: of('rock'),
    sand: of('sand'),
    water: of('water'),
    furrows,
    current,
    trees,
    ways: ways(sheet),
    roofs: roofs(sheet),
  };
}
