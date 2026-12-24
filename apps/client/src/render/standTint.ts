import type { BuildingView } from '@qoti/sim';
import { isPaneCode, palette } from '@qoti/art';
import { Color } from 'three';
import { buildingKey, buildingVariantGeometry } from './kitGeometry';
import type { StandTint } from './standMap';

/**
 * The two colors a building lies in the water with: the mean of its walls and of its roof, read off
 * its own far model (weighed by the faces' area), so whatever a kit, a district or a player paints it, the
 * river has it right. Kept by the model's key, so a home is measured once.
 */
const made = new Map<string, StandTint>();
/** Models are few by the water; past this many the store starts over. */
const KEEP = 400;

export function standTint(b: BuildingView): StandTint {
  const key = buildingKey(b, 'low');
  const hit = made.get(key);
  if (hit) return hit;
  const g = buildingVariantGeometry(b, 'low');
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const c = g.getAttribute('color');
  // Sums of linear red, green, blue and area: upright faces, then faces that look up from over a door.
  const wall = [0, 0, 0, 0];
  const roof = [0, 0, 0, 0];
  for (let i = 0; i + 2 < p.count; i += 3) {
    const ux = p.getX(i + 1) - p.getX(i);
    const uy = p.getY(i + 1) - p.getY(i);
    const uz = p.getZ(i + 1) - p.getZ(i);
    const vx = p.getX(i + 2) - p.getX(i);
    const vy = p.getY(i + 2) - p.getY(i);
    const vz = p.getZ(i + 2) - p.getZ(i);
    const ax = uy * vz - uz * vy;
    const ay = uz * vx - ux * vz;
    const az = ux * vy - uy * vx;
    const area = Math.sqrt(ax * ax + ay * ay + az * az);
    const up = n.getY(i);
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const into = up > 0.35 && y > 0.5 ? roof : Math.abs(up) < 0.35 && y > 0.12 ? wall : null;
    // Window glass carries its window's code where other faces have a color (panes.ts).
    if (!into || isPaneCode(c.getX(i))) continue;
    into[0]! += c.getX(i) * area;
    into[1]! += c.getY(i) * area;
    into[2]! += c.getZ(i) * area;
    into[3]! += area;
  }
  g.dispose();
  const mean = (s: number[], none: number): number =>
    s[3]! > 0.05 ? new Color(s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!).getHex() : none;
  const tint: StandTint = {
    wall: mean(wall, palette.plasterCream),
    roof: mean(roof, palette.roofTerracotta),
  };
  if (made.size >= KEEP) made.clear();
  made.set(key, tint);
  return tint;
}
