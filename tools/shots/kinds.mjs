// The pictures on the New Valley cards, a village of each kind (`npm run shots -- kinds` draws all five into
// apps/client/src/app/title/stills/). Each is a real town: the bench played it from its founding in a valley of that
// kind (tools/shots/towns/, opened as a player opens a valley file). What the picture still wants, a windmill on the
// near side of its wheat or a boat out on the water, is laid into this client's own copy of the valley and never into
// the sim, all of it things the town could build. Then the camera stands where the card will show it best: the card
// crops the picture to a wide band across its middle, and the survey map covers the top right corner.

/** Decor, buildings, fields and paths by tile; a rect is [x0, z0, x1, z1], both corners in it. */
export const KINDS = {
  river: {
    season: 'summer',
    day: 2,
    hour: 9.5,
    view: { x: 93.5, z: 91, distance: 22.5, yaw: 1.05, pitch: 0.34 },
    lay: {
      roads: [[[92, 87, 92, 93], 1]],
      decor: [
        ['rowing-boat', 95.4, 96.6, 40],
        ['rowing-boat', 96.8, 88.4, 70],
        ['rowing-boat', 95.3, 81.6, 60],
        ['rowing-boat', 97.6, 92.6, 20],
        ['mooring-post', 94.3, 96.8, 0],
        ['mooring-post', 94.2, 86.2, 0],
        ['mooring-post', 94.5, 92.6, 0],
        ['reed-bed', 94.4, 90.5, 0],
        ['reed-bed', 94.6, 91.5, 30],
        ['reed-bed', 94.3, 88.6, 0],
        ['reed-bed', 94.4, 98.4, 0],
        ['barrels', 91.6, 96.4, 0],
        ['crates', 91.4, 85.4, 20],
        ['barrels', 92.2, 82.4, 40],
        ['crates', 94.0, 93.4, 70],
        ['bench', 93.4, 89.6, 64],
        ['lantern', 93.6, 92.0, 0],
        ['lantern', 93.4, 87.0, 0],
      ],
    },
  },
  plain: {
    season: 'summer',
    day: 6,
    hour: 17.2,
    view: { x: 77.5, z: 93, distance: 27, yaw: -0.6, pitch: 0.33 },
    lay: {
      clear: [[56, 86, 87, 116]],
      fields: [
        [[60, 92, 86, 96], 255, 1],
        [[60, 98, 86, 102], 255, 2],
        [[60, 104, 84, 109], 210, 3],
      ],
      roads: [
        [[56, 97, 88, 97], 1],
        [[56, 103, 88, 103], 1],
      ],
      buildings: [
        ['windmill', 79, 88, 0],
        ['great-barn', 70, 87, 0],
        ['farmstead', 62, 87, 0],
        ['cottage', 84, 88, 0],
      ],
      decor: [
        ['scarecrow', 72.5, 100.2, 20],
        ['scarecrow', 80.3, 94.2, 200],
        ['scarecrow', 66, 106.5, 100],
      ],
    },
  },
  works: {
    season: 'autumn',
    day: 3,
    hour: 16,
    view: { x: 90, z: 77.5, distance: 19.5, yaw: -0.45, pitch: 0.36 },
    lay: {
      clear: [[84, 72, 93, 84]],
      roads: [
        [[84, 77, 95, 77], 2],
        [[90, 72, 90, 84], 1],
      ],
      buildings: [
        ['quarry', 85, 73, 0],
        ['sawmill', 91, 79, 0],
        ['workshop', 85, 79, 0, 'brick'],
        ['workshop', 91, 73, 3, 'timber'],
      ],
      decor: [
        ['gravel-heap', 84.4, 76.2, 0],
        ['gravel-heap', 88.8, 75.4, 60],
        ['crates', 88.7, 79.4, 0],
        ['crates', 94.6, 76.4, 0],
        ['barrels', 88.8, 81.0, 0],
        ['tool-rack', 90.5, 75.5, 0],
        ['crates', 94.3, 81.2, 30],
        ['barrels', 94.8, 79.0, 0],
        ['crates', 89.0, 82.4, 30],
        ['barrels', 88.6, 80.2, 10],
        ['gravel-heap', 88.6, 74.2, 0],
        ['crates', 90.4, 82.6, 0],
        ['tool-rack', 84.6, 82.2, 0],
        ['lantern', 89.4, 78.4, 0],
        ['lantern', 95.2, 78.2, 0],
      ],
    },
  },
  garden: {
    season: 'summer',
    day: 1,
    hour: 10,
    view: { x: 66, z: 95.3, distance: 14, yaw: -1.75, pitch: 0.32 },
    lay: {
      fell: [
        [62, 93, 80, 110],
        [56, 95, 66, 100],
        [66, 88, 72, 94],
      ],
      bare: [[60, 90, 72, 100]],
      roads: [
        [[66, 96, 67, 97], 1],
        [[67, 97, 80, 97], 1],
        [[72, 97, 72, 104], 1],
      ],
      buildings: [
        ['cottage', 73, 98, 0, 'plaster'],
        ['cottage', 76, 98, 0, 'plaster'],
        ['townhouse', 68, 98, 0, 'brick'],
        ['cottage', 74, 94, 2, 'timber'],
        ['corner-shop', 78, 93, 2, 'brick'],
      ],
      decor: [
        ['old-summerhouse', 65.5, 94.5, 0],
        ['cherry-tree', 63.6, 97.2, 0],
        ['cherry-tree', 67.8, 93.2, 40],
        ['cherry-tree', 70.6, 95.4, 80],
        ['cherry-tree', 61.2, 98.3, 10],
        ['cherry-tree', 71.3, 99.6, 10],
        ['cherry-tree', 58.6, 97.2, 10],
        ['flower-bed', 64.2, 95.8, 0],
        ['flower-bed', 64.7, 96.3, 0],
        ['flower-bed', 66.8, 95.6, 0],
        ['flower-bed', 63.4, 95.9, 0],
        ['flower-bed', 62.6, 96.1, 0],
        ['flower-bed', 67.9, 95.9, 0],
        ['flower-bed', 68.6, 95.9, 0],
        ['flower-bed', 69.3, 95.9, 0],
        ['wildflowers', 60.4, 96.4, 0],
        ['wildflowers', 61.2, 96.0, 30],
        ['wildflowers', 59.6, 96.9, 60],
        ['wildflowers', 62.0, 97.2, 90],
        ['wildflowers', 66.2, 98.6, 20],
        ['wildflowers', 64.8, 98.2, 70],
        ['bench', 63.0, 95.0, 16],
        ['bench', 68.4, 94.8, 0],
        ['rose-arch', 67.2, 96.4, 64],
        ['lantern', 65.9, 96.9, 0],
        ['lantern', 69.2, 98.6, 0],
        ['rowing-boat', 61.8, 92.4, 30],
        ['reed-bed', 57.3, 92.8, 0],
        ['reed-bed', 58.4, 93.6, 0],
        ['skep-stand', 70.2, 94.0, 0],
        ['planter', 68.0, 98.0, 0],
        ['picnic-blanket', 62.2, 95.3, 20],
        ['flower-bed', 62.0, 95.6, 0],
        ['flower-bed', 64.0, 96.8, 0],
        ['flower-bed', 66.6, 97.4, 0],
        ['planter', 65.0, 95.8, 0],
        ['planter', 66.4, 94.0, 0],
        ['wildflowers', 62.8, 94.2, 0],
        ['wildflowers', 63.4, 93.6, 40],
        ['wildflowers', 64.2, 93.2, 80],
        ['wildflowers', 61.4, 95.0, 10],
        ['wildflowers', 60.6, 95.4, 50],
        ['wildflowers', 64.6, 97.6, 50],
        ['wildflowers', 63.0, 98.4, 120],
        ['wildflowers', 65.6, 99.2, 150],
        ['wildflowers', 67.4, 94.4, 20],
        ['wildflowers', 68.8, 94.0, 20],
        ['cherry-tree', 64.0, 91.4, 0],
        ['cherry-tree', 69.2, 97.0, 0],
        ['deck-chairs', 63.8, 94.4, 200],
        ['flower-trellis', 70.0, 97.6, 0],
        ['arbor-seat', 61.4, 96.8, 200],
        ['ornamental-tree', 69.8, 93.0, 0],
        ['flower-bed', 67.2, 98.4, 0],
        ['flower-bed', 65.4, 97.4, 0],
        ['wildflowers', 66.0, 93.2, 30],
        ['wildflowers', 67.0, 92.8, 60],
        ['wildflowers', 62.2, 98.0, 0],
        ['wildflowers', 60.2, 97.6, 70],
      ],
    },
  },
  shrine: {
    season: 'summer',
    day: 2,
    hour: 20.1,
    view: { x: 54.1, z: 126, distance: 7.4, yaw: 0.32, pitch: 0.26 },
    // Every lantern lit, whether or not the lamplighter would have got to it.
    allLamps: true,
    lay: {
      fell: [[44, 108, 62, 142]],
      roads: [
        [[53, 109, 53, 126], 1],
        [[51, 126, 55, 129], 1],
      ],
      decor: [
        ['lantern', 52.4, 125.0, 0],
        ['lantern', 54.6, 125.0, 0],
        ['lantern', 52.4, 122.0, 0],
        ['lantern', 54.6, 122.0, 0],
        ['lantern', 52.4, 119.0, 0],
        ['lantern', 54.6, 119.0, 0],
        ['lantern', 52.4, 116.0, 0],
        ['lantern', 54.6, 116.0, 0],
        ['lantern', 52.4, 113.0, 0],
        ['lantern', 54.6, 113.0, 0],
        ['candle-stand', 51.6, 127.6, 0],
        ['candle-stand', 55.4, 127.6, 0],
        ['bench', 51.2, 124.2, 64],
        ['bench', 56.0, 124.2, 192],
        ['wildflowers', 50.4, 123.0, 0],
        ['wildflowers', 56.9, 122.6, 40],
        ['wildflowers', 50.8, 120.6, 80],
        ['wildflowers', 56.4, 119.4, 20],
        ['cherry-tree', 49.6, 125.8, 0],
        ['cherry-tree', 57.6, 126.2, 60],
        ['cherry-tree', 57.2, 120.4, 20],
        ['cherry-tree', 50.0, 118.4, 20],
        ['candle-stand', 52.2, 128.2, 0],
        ['candle-stand', 54.9, 128.2, 0],
        ['candle-stand', 52.6, 126.4, 0],
        ['candle-stand', 54.5, 126.4, 0],
        ['lantern', 51.9, 127.0, 0],
        ['lantern', 55.2, 127.0, 0],
        ['flower-bed', 52.6, 123.4, 0],
        ['flower-bed', 54.4, 123.4, 0],
        ['wayside-shrine', 50.2, 114.0, 0],
        ['hedge', 49.0, 128.6, 0],
        ['flower-bed', 50.6, 126.6, 0],
        ['flower-bed', 50.6, 127.6, 0],
        ['flower-bed', 56.4, 126.6, 0],
        ['flower-bed', 56.4, 127.6, 0],
        ['wildflowers', 50.4, 128.8, 0],
        ['wildflowers', 56.6, 128.8, 0],
        ['planter', 51.6, 126.2, 0],
        ['planter', 55.5, 126.3, 0],
      ],
    },
  },
};

/** Runs in the page: lays a picture's own things into the Mirror. */
export function lay({ spec, allLamps }) {
  const m = window.__qoti.mirror();
  const N = m.size;
  const TILE = 256;
  const FIELD = 7;
  /** Footprints of what is put up, in tiles, as each stands at rot 0. */
  const SIZES = {
    'corner-shop': [2, 3],
    cottage: [2, 2],
    farmstead: [3, 3],
    'great-barn': [4, 3],
    quarry: [3, 3],
    sawmill: [2, 3],
    townhouse: [2, 2],
    windmill: [2, 2],
    workshop: [3, 3],
  };
  const layers = {};
  for (const k of ['road', 'tree', 'terrain', 'occupant', 'fieldOwner', 'crop'])
    layers[k] = m.layers[k].slice();
  const events = [];
  let id = 930_000;
  const inside = ([x0, z0, x1, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const each = ([x0, z0, x1, z1], fn) => {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) fn(z * N + x);
  };
  const footprint = (def, x, z, rot) => {
    const [w, d] = rot % 2 ? [...SIZES[def]].reverse() : SIZES[def];
    return [x, z, x + w - 1, z + d - 1];
  };
  const decorIn = (r) =>
    [...m.decor.values()].filter((d) => inside(r, Math.floor(d.fx / TILE), Math.floor(d.fz / TILE)));
  for (const r of spec.clear ?? []) {
    for (const b of m.buildings.values()) {
      if (!inside(r, b.x, b.z)) continue;
      events.push({ e: 'building.removed', id: b.id });
      each([b.x, b.z, b.x + 4, b.z + 4], (i) => {
        if (layers.occupant[i] === b.id) layers.occupant[i] = 0;
      });
    }
    for (const l of m.lots.values()) if (inside(r, l.x, l.z)) events.push({ e: 'lot.removed', id: l.id });
    for (const d of decorIn(r)) events.push({ e: 'decor.removed', id: d.id });
    each(r, (i) => {
      for (const k of ['tree', 'road', 'fieldOwner', 'crop']) layers[k][i] = 0;
      if (layers.terrain[i] === FIELD) layers.terrain[i] = 0;
    });
  }
  for (const r of spec.bare ?? []) for (const d of decorIn(r)) events.push({ e: 'decor.removed', id: d.id });
  for (const r of spec.fell ?? []) each(r, (i) => (layers.tree[i] = 0));
  for (const [r, crop, owner] of spec.fields ?? [])
    each(r, (i) => {
      layers.tree[i] = layers.road[i] = layers.occupant[i] = 0;
      layers.terrain[i] = FIELD;
      layers.fieldOwner[i] = owner;
      layers.crop[i] = crop;
    });
  for (const [r, kind] of spec.roads ?? [])
    each(r, (i) => {
      layers.tree[i] = 0;
      layers.road[i] = kind;
    });
  for (const [def, x, z, rot, style] of spec.buildings ?? []) {
    const b = { id: id++, def, x, z, rot, builtBy: 0, handmade: false, stage: 'built', foundation: false };
    each(footprint(def, x, z, rot), (i) => {
      layers.occupant[i] = b.id;
      layers.tree[i] = layers.road[i] = 0;
    });
    // Open, staffed and at work, so its chimney smokes.
    const at = { jobs: 2, workers: 2, present: 2, status: 0, condition: 100, paused: false, progress: 0.5 };
    const runtime = { ...at, input: [], output: [], store: [] };
    events.push({ e: 'building.added', b: { ...b, ...(style ? { style } : {}), runtime } });
  }
  for (const [def, x, z, rot] of spec.decor ?? [])
    events.push({
      e: 'decor.added',
      d: { id: id++, def, fx: Math.round(x * TILE), fz: Math.round(z * TILE), rot, builtBy: 0 },
    });
  if (allLamps) m.supplies.value = null;
  m.apply({
    t: m.lastTurn.value,
    events,
    patches: Object.entries(layers).map(([layer, data]) => ({ layer, rect: [0, 0, N - 1, N - 1], data })),
  });
}
