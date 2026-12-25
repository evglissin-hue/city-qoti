// A resident's portrait, a small inked bust of a person in the interface's hand: warm ink
// outlines, flat fills, a soft round ground. Who they look like (skin, hair and its style, a beard, a
// thinning crown, their build, the hat they wear every day, the neckerchief in their folk's color,
// the shirt) comes from `residentLook` (@qoti/art), fed by `lookInput` (render/lookInput.ts), the
// same call the figure in the valley makes, so the portrait and the figure are plainly one person.
// At list sizes (about 26 px) the drawing simplifies: the bust is drawn a little larger, the lines a
// little bolder, and the small things (ears, a feather, a part line, a strap) are left out.
import { content } from '@qoti/content';
import { residentLook, type ResidentLook, type ResidentLookInput } from '@qoti/art';
import type { JSX } from 'preact';
import { useId } from 'preact/hooks';

const INK = 'var(--ink-line)';
const INK_N = 0x4a3626;
const PAPER = 0xfbf3e2;

/** What a screen reader hears: the folk, never the historical species id ("One of the Riverfolk"). */
export function folkLabel(species: string): string {
  const folk = content.speciesById.get(species)?.plural;
  return folk ? `One of the ${folk}` : 'A neighbor';
}

const hex = (n: number): string => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

/** Mixes two sRGB colors: `t` of the way from `a` to `b`. */
export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => {
    const x = (a >> s) & 255;
    const y = (b >> s) & 255;
    return Math.round(x + (y - x) * t) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Below this many pixels a portrait is drawn in its list hand. */
const SMALL = 32;

type Neckwear = 'kerchief' | 'scarf' | 'longscarf' | 'shawl';

/** The shape of a face and shoulders for a stage and a build. */
export interface Frame {
  cx: number;
  /** The head's middle, its half width and half height, the chin's half width. */
  hy: number;
  rx: number;
  ry: number;
  jaw: number;
  /** The shoulder line, the shoulders' half width, the neck's half width. */
  sy: number;
  sw: number;
  nw: number;
}

export function frameOf(look: ResidentLook, stage: string): Frame {
  const child = stage === 'child';
  if (child) return { cx: 24, hy: 23.5, rx: 8.4, ry: 8.5, jaw: 5.4, sy: 37.4, sw: 11.5, nw: 2.6 };
  const b = look.build;
  const young = stage === 'young';
  return {
    cx: 24,
    hy: 21.5,
    rx: b === 'slight' ? 7.3 : b === 'stout' ? 8.5 : 7.8,
    ry: 9.4,
    jaw: (b === 'slight' ? 3.1 : b === 'stout' ? 5 : 3.8) + (look.woman ? -0.3 : 0.2),
    sy: 35.6,
    sw: (b === 'slight' ? 13.8 : b === 'stout' ? 17.4 : 15.4) - (look.woman || young ? 0.8 : 0),
    nw: b === 'slight' ? 2.7 : b === 'stout' ? 3.7 : 3.1,
  };
}

/** Circles that read as one outlined cloud: the outlines first, then the fills over their insides. */
function cloud(
  dots: readonly [number, number, number][],
  fill: string,
  sw: number,
  key: string,
): JSX.Element {
  return (
    <g key={key} data-part="hair">
      {dots.map(([x, y, r], i) => (
        <circle key={`o${i}`} cx={x} cy={y} r={r} fill={fill} stroke-width={sw} />
      ))}
      {dots.map(([x, y, r], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={r - sw * 0.5} fill={fill} stroke="none" />
      ))}
    </g>
  );
}

/** Hair drawn behind the face (a bun at the nape, a bob's back, curls' volume). */
function hairBehind(
  look: ResidentLook,
  f: Frame,
  hat: string | null,
  hair: string,
  sw: number,
): JSX.Element[] {
  const { cx, hy, rx, ry } = f;
  const top = hy - ry;
  const out: JSX.Element[] = [];
  const s = look.hairStyle;
  // A bun on the crown; under a hat it is pinned at the nape, out of sight from the front.
  if (s === 'bun' && !hat)
    out.push(
      <circle key="bun" data-part="bun" cx={cx} cy={top - 1.6} r={f.rx > 8.3 ? 3.2 : 3.6} fill={hair} />,
    );
  if (s === 'curls' && !look.bald) {
    const dots: [number, number, number][] = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.08 - (1.16 * i) / (n - 1));
      dots.push([cx + Math.cos(a) * (rx + 0.6), hy - 1 - Math.sin(a) * (ry + 0.2), 3.1]);
    }
    out.push(cloud(dots, hair, sw, 'curls'));
  }
  if (s === 'braid') {
    // The braid's root behind the ear; the braid itself falls over the shoulder in front (hairFront).
    out.push(<ellipse key="root" cx={f.cx + rx - 0.2} cy={hy + 3} rx={2.2} ry={3} fill={hair} />);
  }
  return out;
}

/** The hair over the head and face: the cap with its hairline, a fringe, a part. */
function hairOver(look: ResidentLook, f: Frame, small: boolean, hair: string, sw: number): JSX.Element[] {
  const { cx, hy, rx, ry } = f;
  const L = cx - rx;
  const R = cx + rx;
  const top = hy - ry;
  const s = look.hairStyle;
  const out: JSX.Element[] = [];
  if (look.bald) {
    // A thinning crown: what is left is over the ears and round the back.
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? L : R;
      out.push(
        <path
          key={`side${side}`}
          data-part="hair"
          d={`M${x0 + side * 0.5} ${hy - 0.4} L${x0 + side * 0.8} ${hy - 2.6} Q${x0 + side * 0.2} ${hy - 3.8} ${x0 - side * 1.3} ${hy - 2.8} L${x0 - side * 1.1} ${hy - 0.4} Z`}
          fill={hair}
        />,
      );
    }
    return out;
  }
  if (s === 'crop') {
    out.push(
      <path
        key="cap"
        data-part="hair"
        d={`M${L - 0.5} ${hy + 1.2} L${L - 0.7} ${hy - 3} C${L - 0.8} ${top - 1.2} ${R + 0.8} ${top - 1.2} ${R + 0.7} ${hy - 3} L${R + 0.5} ${hy + 1.2} L${R - 1} ${hy + 1.2} L${R - 1.1} ${hy - 2.6} C${cx + 3} ${hy - 4.4} ${cx - 3} ${hy - 4.4} ${L + 1.1} ${hy - 2.6} L${L + 1} ${hy + 1.2} Z`}
        fill={hair}
      />,
    );
  } else if (s === 'part') {
    const px = cx - rx * 0.42;
    out.push(
      <path
        key="cap"
        data-part="hair"
        d={`M${L - 0.5} ${hy + 1.2} L${L - 0.8} ${hy - 3} C${L - 1} ${top - 1.8} ${R + 0.9} ${top - 1.6} ${R + 0.8} ${hy - 3.2} L${R + 0.5} ${hy + 1.2} L${R - 1} ${hy + 1.2} L${R - 1.2} ${hy - 1.4} C${cx + 2.6} ${hy - 6.6} ${cx - 1.6} ${hy - 3.8} ${L + 1} ${hy - 2.2} L${L + 1} ${hy + 1.2} Z`}
        fill={hair}
      />,
    );
    if (!small)
      out.push(
        <path
          key="line"
          d={`M${px} ${top - 0.6} Q${px + 0.6} ${top + 1.6} ${px + 2.6} ${top + 3.2}`}
          fill="none"
          stroke-width={sw * 0.7}
        />,
      );
  } else if (s === 'bob') {
    const b = hy + 5.6;
    out.push(
      <path
        key="bob"
        data-part="hair"
        d={`M${L - 2.2} ${b} C${L - 2.8} ${hy - 4} ${L - 1.6} ${top - 1.6} ${cx} ${top - 1.6} C${R + 1.6} ${top - 1.6} ${R + 2.8} ${hy - 4} ${R + 2.2} ${b} Q${R + 0.6} ${b + 1} ${R - 0.6} ${b - 0.2} L${R - 0.7} ${hy - 2.4} L${cx - 2.8} ${hy - 3} L${L + 0.7} ${hy - 2.4} L${L + 0.6} ${b - 0.2} Q${L - 0.6} ${b + 1} ${L - 2.2} ${b} Z`}
        fill={hair}
      />,
    );
  } else if (s === 'curls') {
    const dots: [number, number, number][] = [];
    for (let i = 0; i < 4; i++) dots.push([cx - 4.5 + i * 3, hy - 4.4 - (i === 1 || i === 2 ? 0.5 : 0), 2.1]);
    out.push(
      <path
        key="cap"
        data-part="hair"
        d={`M${L - 0.6} ${hy + 1} C${L - 1} ${top - 1.2} ${R + 1} ${top - 1.2} ${R + 0.6} ${hy + 1} L${R - 1} ${hy + 1} L${R - 1.2} ${hy - 3} L${L + 1.2} ${hy - 3} L${L + 1} ${hy + 1} Z`}
        fill={hair}
        stroke="none"
      />,
    );
    out.push(cloud(dots, hair, sw, 'fringe'));
  } else {
    // A bun or a braid: hair drawn smooth and back from a middle part.
    out.push(
      <path
        key="cap"
        data-part="hair"
        d={`M${L - 0.5} ${hy + 2} L${L - 0.7} ${hy - 3} C${L - 0.8} ${top - 1} ${R + 0.8} ${top - 1} ${R + 0.7} ${hy - 3} L${R + 0.5} ${hy + 2} L${R - 0.9} ${hy + 1} C${R - 1.2} ${hy - 4.4} ${cx + 1.2} ${hy - 4.6} ${cx} ${hy - 4.2} C${cx - 1.2} ${hy - 4.6} ${L + 1.2} ${hy - 4.4} ${L + 0.9} ${hy + 1} Z`}
        fill={hair}
      />,
    );
    if (!small)
      out.push(
        <path key="line" d={`M${cx} ${top - 0.8} V${hy - 4.6}`} fill="none" stroke-width={sw * 0.7} />,
      );
  }
  return out;
}

/** A braid over the right shoulder: a row of plaits that narrows to a tie and a tuft. */
function braid(f: Frame, hair: string, small: boolean): JSX.Element {
  const x0 = f.cx + f.rx + 0.4;
  const y0 = f.hy + 4;
  const n = small ? 4 : 5;
  const plaits: JSX.Element[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    plaits.push(
      <ellipse
        key={i}
        cx={x0 + t * 1.6}
        cy={y0 + i * (small ? 3.4 : 2.7)}
        rx={2.1 - t * 0.5}
        ry={small ? 2.1 : 1.8}
        fill={hair}
      />,
    );
  }
  const yEnd = y0 + (n - 1) * (small ? 3.4 : 2.7);
  return (
    <g data-part="braid">
      {plaits}
      <path d={`M${x0 + 1.6} ${yEnd + 1.2} l-1.2 3 h2.6 z`} fill={hair} />
      <rect x={x0 + 0.4} y={yEnd + 0.8} width={2.4} height={1.2} rx={0.5} fill="#b5523b" />
    </g>
  );
}

/** A beard or a mustache, in the hair's color. */
function beardOf(look: ResidentLook, f: Frame, hair: string): JSX.Element | null {
  const { cx, hy, rx, ry, jaw } = f;
  const L = cx - rx;
  const R = cx + rx;
  const chin = hy + ry;
  if (look.beard === 'beard')
    return (
      <path
        data-part="beard"
        d={`M${L + 0.1} ${hy + 0.6} C${L + 0.2} ${hy + 6} ${cx - jaw - 1} ${chin + 2.4} ${cx} ${chin + 2.4} C${cx + jaw + 1} ${chin + 2.4} ${R - 0.2} ${hy + 6} ${R - 0.1} ${hy + 0.6} L${R - 1.4} ${hy + 1.6} C${R - 1.8} ${hy + 4.4} ${cx + 3.6} ${hy + 4.2} ${cx} ${hy + 4.6} C${cx - 3.6} ${hy + 4.2} ${L + 1.8} ${hy + 4.4} ${L + 1.4} ${hy + 1.6} Z`}
        fill={hair}
      />
    );
  if (look.beard === 'mustache')
    return (
      <path
        data-part="mustache"
        d={`M${cx - 3.6} ${hy + 6.4} Q${cx - 2.4} ${hy + 4.3} ${cx} ${hy + 4.9} Q${cx + 2.4} ${hy + 4.3} ${cx + 3.6} ${hy + 6.4} Q${cx} ${hy + 5.6} ${cx - 3.6} ${hy + 6.4} Z`}
        fill={hair}
      />
    );
  return null;
}

/** The hat the figure wears every day, simply but recognizably, over the hair (exported for its test). */
export function hatOf(kind: string, color: number, f: Frame, small: boolean): JSX.Element {
  const { cx, hy, rx, ry } = f;
  const L = cx - rx;
  const R = cx + rx;
  const top = hy - ry;
  const hb = top + 3.4;
  const c = hex(color);
  const dark = hex(mix(color, INK_N, 0.35));
  const light = hex(mix(color, 0xffffff, 0.45));
  const dome = (lift: number, wide = 0.8) =>
    `M${L - wide} ${hb} C${L - wide} ${top - lift} ${R + wide} ${top - lift} ${R + wide} ${hb} Z`;
  let parts: JSX.Element[];
  switch (kind) {
    case 'cap':
      parts = [
        <path key="d" d={dome(2.4)} fill={c} />,
        <path
          key="p"
          d={`M${L - 0.6} ${hb} Q${cx} ${hb + 3.6} ${R + 0.6} ${hb} Q${cx} ${hb + 1.2} ${L - 0.6} ${hb} Z`}
          fill={dark}
        />,
        ...(small ? [] : [<circle key="b" cx={cx} cy={top - 1} r={0.8} fill={dark} />]),
      ];
      break;
    case 'straw':
      parts = [
        <ellipse key="b" cx={cx} cy={hb} rx={rx + 7} ry={2.6} fill={c} />,
        <path
          key="d"
          d={`M${L + 0.4} ${hb} C${L + 0.4} ${top - 3.4} ${R - 0.4} ${top - 3.4} ${R - 0.4} ${hb} Z`}
          fill={c}
        />,
        <path key="r" d={`M${L + 0.5} ${hb - 1.9} H${R - 0.5} V${hb - 0.1} H${L + 0.5} Z`} fill="#b5523b" />,
      ];
      break;
    case 'souwester':
      parts = [
        <path key="d" d={dome(2.6, 0.4)} fill={c} />,
        <path
          key="b"
          d={`M${cx - rx - 5.5} ${hb + 4.2} Q${cx} ${hb - 3.4} ${cx + rx + 5.5} ${hb + 4.2} Q${cx} ${hb + 0.8} ${cx - rx - 5.5} ${hb + 4.2} Z`}
          fill={c}
        />,
      ];
      break;
    case 'felt':
      parts = [
        <path
          key="d"
          d={`M${L + 0.2} ${hb} C${L} ${top - 2.6} ${cx - 2.6} ${top - 5.4} ${cx} ${top - 3.8} C${cx + 2.6} ${top - 5.4} ${R} ${top - 2.6} ${R - 0.2} ${hb} Z`}
          fill={c}
        />,
        <ellipse key="b" cx={cx} cy={hb} rx={rx + 4} ry={1.9} fill={c} />,
        ...(small
          ? []
          : [
              <path key="f" d={`M${R - 1} ${hb - 2} q3.4 -3 4.4 -7.2 q-2.6 2.4 -4.8 6.6 z`} fill="#b5523b" />,
            ]),
      ];
      break;
    case 'boater':
      parts = [
        <ellipse key="b" cx={cx} cy={hb} rx={rx + 4.6} ry={1.7} fill={c} />,
        <path key="d" d={`M${L + 0.6} ${hb} V${hb - 4.4} H${R - 0.6} V${hb} Z`} fill={c} />,
        <path key="r" d={`M${L + 0.6} ${hb - 0.2} V${hb - 2.2} H${R - 0.6} V${hb - 0.2} Z`} fill="#34435a" />,
      ];
      break;
    case 'bonnet':
      parts = [
        // The brim frames the face; the crown sits behind it, and the ribbon ties under the chin.
        <path
          key="b"
          d={`M${L - 2.6} ${hb + 5.6} C${L - 3.4} ${top - 5.6} ${R + 3.4} ${top - 5.6} ${R + 2.6} ${hb + 5.6} L${R + 0.4} ${hb + 5} C${R + 0.6} ${top - 1.6} ${L - 0.6} ${top - 1.6} ${L - 0.4} ${hb + 5} Z`}
          fill={c}
        />,
        <path
          key="r"
          d={`M${L - 2.2} ${hb + 1} Q${cx} ${top - 6.4} ${R + 2.2} ${hb + 1} L${R + 1.9} ${hb - 0.8} Q${cx} ${top - 8} ${L - 1.9} ${hb - 0.8} Z`}
          fill={dark}
        />,
        ...(small ? [] : [<circle key="k" cx={R + 1.6} cy={hb + 5.4} r={1} fill={dark} />]),
      ];
      break;
    case 'bowler':
      parts = [
        <path
          key="d"
          d={`M${L + 0.6} ${hb} C${L + 0.2} ${top - 4.6} ${R - 0.2} ${top - 4.6} ${R - 0.6} ${hb} Z`}
          fill={c}
        />,
        <path
          key="b"
          d={`M${L - 2.4} ${hb - 1} Q${cx} ${hb + 2.4} ${R + 2.4} ${hb - 1} Q${cx} ${hb + 0.4} ${L - 2.4} ${hb - 1} Z`}
          fill={c}
        />,
      ];
      break;
    case 'top':
      parts = [
        <path
          key="c"
          d={`M${cx - 5.6} ${hb} L${cx - 6.2} ${top - 7} H${cx + 6.2} L${cx + 5.6} ${hb} Z`}
          fill={c}
        />,
        <path
          key="r"
          d={`M${cx - 5.6} ${hb - 0.2} L${cx - 5.8} ${hb - 2.4} H${cx + 5.8} L${cx + 5.6} ${hb - 0.2} Z`}
          fill={hex(INK_N)}
        />,
        <ellipse key="b" cx={cx} cy={hb} rx={rx + 2.6} ry={1.5} fill={c} />,
      ];
      break;
    case 'wide':
      parts = [
        <ellipse key="b" cx={cx} cy={hb} rx={rx + 7.4} ry={2.4} fill={c} />,
        <path
          key="d"
          d={`M${L + 0.6} ${hb} C${L + 0.4} ${top - 4} ${R - 0.4} ${top - 4} ${R - 0.6} ${hb} Z`}
          fill={c}
        />,
        <path
          key="r"
          d={`M${L + 0.6} ${hb - 1.8} H${R - 0.6} V${hb - 0.1} H${L + 0.6} Z`}
          fill={hex(INK_N)}
        />,
        ...(small
          ? []
          : [
              <path
                key="f"
                d={`M${R - 1.6} ${hb - 1.6} q4 -2.4 6.4 -7 q-3.4 1.8 -6.8 6.4 z`}
                fill="#b8693a"
              />,
            ]),
      ];
      break;
    case 'beret':
      parts = [
        <ellipse
          key="d"
          cx={cx + 1.2}
          cy={top + 0.6}
          rx={rx + 2.6}
          ry={3.6}
          fill={c}
          transform={`rotate(-8 ${cx + 1.2} ${top + 0.6})`}
        />,
        <path key="s" d={`M${cx + 1.4} ${top - 2.8} v-1.6`} fill="none" />,
      ];
      break;
    case 'knit':
      parts = [
        <path key="d" d={dome(3.6)} fill={c} />,
        <path
          key="r"
          d={`M${L - 1} ${hb + 0.6} V${hb - 2.4} Q${cx} ${hb - 3.4} ${R + 1} ${hb - 2.4} V${hb + 0.6} Q${cx} ${hb - 0.4} ${L - 1} ${hb + 0.6} Z`}
          fill={dark}
        />,
        <circle key="p" cx={cx} cy={top - 3.4} r={2.3} fill={light} />,
      ];
      break;
    case 'captain':
      parts = [
        <path key="d" d={`M${L - 0.2} ${hb} V${hb - 3} H${R + 0.2} V${hb} Z`} fill={c} />,
        <ellipse key="t" cx={cx} cy={hb - 3.4} rx={rx + 1.8} ry={2} fill="#f7f4ec" />,
        <path key="p" d={`M${L - 0.4} ${hb} Q${cx} ${hb + 3.2} ${R + 0.4} ${hb} Z`} fill={hex(INK_N)} />,
        ...(small ? [] : [<circle key="g" cx={cx} cy={hb - 1.5} r={0.9} fill="#d6a73e" />]),
      ];
      break;
    case 'baker':
      parts = [
        cloud(
          [
            [cx - 3.6, hb - 6.4, 3.6],
            [cx + 3.6, hb - 6.4, 3.6],
            [cx, hb - 8.2, 4.2],
          ],
          c,
          1.1,
          'puff',
        ),
        <path key="r" d={`M${L + 0.2} ${hb} V${hb - 3.6} H${R - 0.2} V${hb} Z`} fill={c} />,
      ];
      break;
    default:
      parts = [<path key="d" d={dome(2.4)} fill={c} />];
  }
  return (
    <g data-part="hat" data-hat={kind}>
      {parts}
    </g>
  );
}

/** What is worn at the neck, in the folk's color. */
function neckwearOf(kind: Neckwear, color: string, f: Frame, small: boolean): JSX.Element {
  const { cx, sy, nw, sw } = f;
  const band = `M${cx - nw - 1.4} ${sy - 1.8} Q${cx} ${sy + 0.6} ${cx + nw + 1.4} ${sy - 1.8} L${cx + nw + 1.9} ${sy + 0.6} Q${cx} ${sy + 3.4} ${cx - nw - 1.9} ${sy + 0.6} Z`;
  if (kind === 'shawl')
    return (
      <g data-part="neck" data-neck={kind}>
        <path
          d={`M${cx - sw + 1} ${sy + 3} Q${cx - sw + 3} ${sy - 1} ${cx - nw - 1} ${sy - 1.6} Q${cx} ${sy + 0.6} ${cx + nw + 1} ${sy - 1.6} Q${cx + sw - 3} ${sy - 1} ${cx + sw - 1} ${sy + 3} L${cx + 2} ${sy + 11} L${cx} ${sy + 9} L${cx - 2} ${sy + 11} Z`}
          fill={color}
        />
      </g>
    );
  if (kind === 'kerchief')
    return (
      <g data-part="neck" data-neck={kind}>
        <path
          d={`M${cx - 3.4} ${sy + 0.8} L${cx + 3.4} ${sy + 0.8} L${cx + 0.4} ${sy + 6.2} Z`}
          fill={color}
        />
        <path d={band} fill={color} />
      </g>
    );
  // A scarf: a thicker band and an end that hangs down the chest.
  return (
    <g data-part="neck" data-neck={kind}>
      <path
        d={`M${cx + 1.2} ${sy + 0.8} L${cx + 4.6} ${sy + 0.4} L${cx + 5.4} ${sy + 11} L${cx + 2.2} ${sy + 11.4} Z`}
        fill={color}
      />
      {!small && (
        <path
          d={`M${cx + 2.4} ${sy + 10.4} v1.6 M${cx + 3.6} ${sy + 10.3} v1.6 M${cx + 4.8} ${sy + 10.2} v1.6`}
          fill="none"
          stroke-width={0.8}
        />
      )}
      <path
        d={`M${cx - nw - 1.8} ${sy - 2.4} Q${cx} ${sy + 0.2} ${cx + nw + 1.8} ${sy - 2.4} L${cx + nw + 2.4} ${sy + 1.2} Q${cx} ${sy + 4.2} ${cx - nw - 2.4} ${sy + 1.2} Z`}
        fill={color}
      />
    </g>
  );
}

export interface PortraitProps {
  /** Who it is: `lookInput(mirror, resident)` (render/lookInput.ts), the figure's own input. */
  who: ResidentLookInput;
  size?: number;
  /** Mood band 0 to 4: the mouth turns a little up for content, flat, or a little down for unhappy. */
  mood?: number;
}

export function Portrait({ who, size = 56, mood }: PortraitProps) {
  const clip = `pc${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const look = residentLook(who);
  const stage = who.stage ?? 'adult';
  const child = stage === 'child';
  const elder = stage === 'elder';
  const small = size <= SMALL;
  const sw = small ? 1.5 : 1.15;
  const f = frameOf(look, stage);
  const { cx, hy, rx, ry, sy, sw: shoulders, nw, jaw } = f;
  const L = cx - rx;
  const R = cx + rx;
  const top = hy - ry;
  const chin = hy + ry;

  const skin = hex(look.skin);
  const hair = hex(look.hair);
  const cloth = hex(look.cloth);
  const ground = hex(mix(look.folk, PAPER, 0.84));
  const brow = hex(mix(look.hair, INK_N, look.hair === 0xe2ded4 || look.hair === 0x9a968e ? 0.45 : 0.3));
  const hatX = look.extras.find((e) => e.kind.startsWith('hat:'));
  const hat = hatX ? hatX.kind.slice(4) : null;
  const neckX = look.extras.find(
    (e) => e.kind === 'kerchief' || e.kind === 'scarf' || e.kind === 'longscarf' || e.kind === 'shawl',
  );
  const neck = (neckX?.kind ?? 'kerchief') as Neckwear;
  const has = (k: string) => look.extras.find((e) => e.kind === k);
  const apron = has('apron');
  const overalls = has('overalls');
  const satchel = has('satchel');
  const bow = has('bow');
  const goggles = has('goggles');

  const band = mood ?? 3;
  const my = hy + (child ? 5.4 : 6.6);
  const mouth =
    band >= 3
      ? `M${cx - 2.1} ${my} Q${cx} ${my + 1.1} ${cx + 2.1} ${my}`
      : band === 2
        ? `M${cx - 1.8} ${my + 0.3} H${cx + 1.8}`
        : `M${cx - 2} ${my + 0.7} Q${cx} ${my - 0.3} ${cx + 2} ${my + 0.7}`;
  const eyeY = hy + (child ? 1.1 : 0.4);
  const eyeX = child ? 3.3 : 3.2;
  const eyeR = small ? 1.25 : child ? 1.1 : 0.95;

  const face = `M${L} ${hy - 1} C${L} ${top + 1.5} ${cx - rx * 0.55} ${top} ${cx} ${top} C${cx + rx * 0.55} ${top} ${R} ${top + 1.5} ${R} ${hy - 1} C${R} ${hy + ry * 0.55} ${cx + jaw} ${chin} ${cx} ${chin} C${cx - jaw} ${chin} ${L} ${hy + ry * 0.55} ${L} ${hy - 1} Z`;
  const body = `M${cx - shoulders - 4} 50 C${cx - shoulders - 3} ${sy + 3} ${cx - shoulders + 1} ${sy} ${cx - nw - 2} ${sy - 0.6} L${cx + nw + 2} ${sy - 0.6} C${cx + shoulders - 1} ${sy} ${cx + shoulders + 3} ${sy + 3} ${cx + shoulders + 4} 50 Z`;
  const scale = small ? 1.24 : 1.1;

  return (
    <svg
      class="portrait"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label={folkLabel(who.species)}
      data-style={look.hairStyle}
      data-stage={stage}
      stroke={INK}
      stroke-width={sw}
      stroke-linejoin="round"
      stroke-linecap="round"
    >
      <defs>
        <clipPath id={clip}>
          <circle cx="24" cy="24" r="22" />
        </clipPath>
        {hat && (
          <clipPath id={`${clip}h`}>
            <rect x="0" y={top + (hat === 'beret' ? 1.4 : 2.6)} width="48" height="48" />
          </clipPath>
        )}
      </defs>
      <circle cx="24" cy="24" r="22.5" fill={ground} stroke-width={small ? 1.4 : 1.5} />
      {!small && <circle cx="24" cy="24" r="19.8" fill="none" stroke-dasharray="1.5 2.5" opacity="0.3" />}
      <g clip-path={`url(#${clip})`}>
        <g transform={`translate(24 ${small ? 25 : 27}) scale(${scale}) translate(-24 -27)`}>
          <g clip-path={hat ? `url(#${clip}h)` : undefined}>{hairBehind(look, f, hat, hair, sw)}</g>
          <path data-part="cloth" d={body} fill={cloth} />
          {look.vest && !apron && !overalls && (
            <g data-part="vest" fill={hex(look.legs)}>
              <path
                d={`M${cx - nw - 1.6} ${sy - 0.4} L${cx - 0.6} ${sy + 7} L${cx - 0.6} 50 L${cx - shoulders + 3.6} 50 L${cx - shoulders + 3.8} ${sy + 2} Z`}
              />
              <path
                d={`M${cx + nw + 1.6} ${sy - 0.4} L${cx + 0.6} ${sy + 7} L${cx + 0.6} 50 L${cx + shoulders - 3.6} 50 L${cx + shoulders - 3.8} ${sy + 2} Z`}
              />
            </g>
          )}
          {(apron || overalls) && (
            <g data-part={apron ? 'apron' : 'overalls'} fill={hex((apron ?? overalls)!.color)}>
              <path d={`M${cx - 5} 50 V${sy + 5.6} H${cx + 5} V50 Z`} />
              <path
                d={`M${cx - 4.4} ${sy + 5.6} L${cx - nw - 3.2} ${sy - 0.2} M${cx + 4.4} ${sy + 5.6} L${cx + nw + 3.2} ${sy - 0.2}`}
                fill="none"
                stroke={hex((apron ?? overalls)!.color)}
                stroke-width={1.4}
              />
            </g>
          )}
          {satchel && !small && (
            <path
              data-part="satchel"
              d={`M${cx - shoulders + 3} ${sy + 0.4} L${cx + shoulders - 1} 50`}
              fill="none"
              stroke={hex(satchel.color)}
              stroke-width={1.8}
            />
          )}
          <path
            d={`M${cx - nw} ${chin - 3} V${sy + 1} Q${cx} ${sy + 2.6} ${cx + nw} ${sy + 1} V${chin - 3} Z`}
            fill={skin}
            data-part="neck-skin"
          />
          {neckwearOf(neck, hex(neckX?.color ?? look.folk), f, small)}
          {!small && look.hairStyle !== 'bob' && (
            <g fill={skin}>
              <ellipse cx={L - 0.3} cy={hy + 1.4} rx={1.4} ry={2.2} />
              <ellipse cx={R + 0.3} cy={hy + 1.4} rx={1.4} ry={2.2} />
            </g>
          )}
          <path data-part="skin" d={face} fill={skin} />
          {beardOf(look, f, hair)}
          <g clip-path={hat ? `url(#${clip}h)` : undefined}>{hairOver(look, f, small, hair, sw)}</g>
          {look.hairStyle === 'braid' && braid(f, hair, small)}
          {bow && !hat && (
            // A ribbon bow pinned flat in the hair above the temple, its loops to either side.
            <g data-part="bow" fill={hex(bow.color)} stroke-width={sw * 0.8}>
              <path
                d={`M${L + 3.4} ${top + 3.6} l-2.6 -1.3 v2.6 z M${L + 3.4} ${top + 3.6} l2.6 -1.3 v2.6 z`}
              />
            </g>
          )}
          {hat && hatX && hatOf(hat, hatX.color, f, small)}
          {goggles && !small && (
            <g data-part="goggles" fill={hex(mix(goggles.color, 0xffffff, 0.5))}>
              <circle cx={cx - 2.4} cy={top + 3} r={1.6} />
              <circle cx={cx + 2.4} cy={top + 3} r={1.6} />
            </g>
          )}
          {/* The face: brows, small dark eyes, a nose, a quiet mouth. */}
          <g data-part="face">
            <path
              d={`M${cx - eyeX - 1.6} ${eyeY - 2.2} Q${cx - eyeX} ${eyeY - 3} ${cx - eyeX + 1.4} ${eyeY - 2.4} M${cx + eyeX + 1.6} ${eyeY - 2.2} Q${cx + eyeX} ${eyeY - 3} ${cx + eyeX - 1.4} ${eyeY - 2.4}`}
              fill="none"
              stroke={brow}
              stroke-width={small ? 1.3 : 1}
            />
            <ellipse cx={cx - eyeX} cy={eyeY} rx={eyeR * 0.9} ry={eyeR * 1.15} fill={INK} stroke="none" />
            <ellipse cx={cx + eyeX} cy={eyeY} rx={eyeR * 0.9} ry={eyeR * 1.15} fill={INK} stroke="none" />
            <path
              d={
                small
                  ? `M${cx + 0.2} ${eyeY + 1.4} Q${cx - 0.8} ${eyeY + 3.4} ${cx + 0.5} ${eyeY + 3.6}`
                  : `M${cx + 0.3} ${eyeY + 1.2} Q${cx - 1.1} ${eyeY + 4} ${cx + 0.7} ${eyeY + 4.2}`
              }
              fill="none"
              stroke-width={small ? 1.1 : 0.9}
              opacity="0.85"
            />
            <path data-part="mouth" d={mouth} fill="none" stroke-width={small ? 1.2 : 1} />
            {elder && !small && (
              <path
                d={`M${cx - eyeX - 2.6} ${eyeY + 0.2} l-0.9 0.6 M${cx + eyeX + 2.6} ${eyeY + 0.2} l0.9 0.6 M${cx - 3.2} ${my - 1.8} q-0.8 1 -0.4 2.2 M${cx + 3.2} ${my - 1.8} q0.8 1 0.4 2.2`}
                fill="none"
                stroke-width={0.6}
                opacity="0.5"
              />
            )}
          </g>
        </g>
      </g>
    </svg>
  );
}
