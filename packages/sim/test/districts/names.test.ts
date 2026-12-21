// A district is named from what stands in it, drawn further it is named again, and a seat's own name
// holds from then on.
import { describe, expect, it } from 'vitest';
import { districtViews } from '../../src/view/districts';
import { run } from '../helpers';
import { paintDistrict, row, townFixture } from './helpers';

describe('district names', () => {
  it('names a district from the first notable building standing in it', () => {
    const { state } = townFixture();
    // The windmill (65, 42) and the bakery beside it: the mill names it before the forge does.
    paintDistrict(state, 1, [64, 40, 70, 49]);
    expect(row(state, 1).name).toBe('Mill Quarter');
    // Open ground: a plain word, by its id.
    paintDistrict(state, 2, [100, 100, 104, 104]);
    expect(row(state, 2).name).toBe('Long Quarter');
  });

  it('never gives two districts one name', () => {
    const { state } = townFixture();
    // Both wells: the second takes a prefix.
    paintDistrict(state, 1, [59, 51, 62, 54]);
    paintDistrict(state, 2, [59, 71, 62, 74]);
    expect(row(state, 1).name).toBe('Well Quarter');
    expect(row(state, 2).name).toBe('Upper Well Quarter');
  });

  it('is named again as it is drawn further, until a seat names it', () => {
    const { state } = townFixture();
    paintDistrict(state, 1, [100, 100, 104, 104]);
    expect(row(state, 1).name).toBe('Green Quarter');
    paintDistrict(state, 1, [34, 46, 37, 49]);
    expect(row(state, 1).name).toBe('Hall Quarter');
    run(state, { t: 'district.rename', id: 1, name: 'Thistle Side' }, 1);
    paintDistrict(state, 1, [64, 40, 70, 49]);
    expect(row(state, 1).name).toBe('Thistle Side');
    expect(row(state, 1).renamedBy).toBe(1);
    expect(districtViews(state)[0]).toMatchObject({ name: 'Thistle Side', renamedBy: 1 });
  });

  it('is gone with its tiles when removed, and its id is free again', () => {
    const { state } = townFixture();
    paintDistrict(state, 1, [64, 40, 70, 49]);
    run(state, { t: 'district.remove', id: 1 });
    expect(state.districts.list).toEqual([]);
    expect(state.map.district.some((v) => v !== 0)).toBe(false);
    paintDistrict(state, 1, [59, 51, 62, 54]);
    expect(row(state, 1).name).toBe('Well Quarter');
  });
});
