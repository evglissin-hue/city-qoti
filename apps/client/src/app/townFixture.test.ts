// The Town scene (?debug&fixture=town) is a snapshot of a run of the bench's autoplayer, played past
// the Town's seal into the Age of Steam. The bench plays its Town checks on from it too (the outcomes'
// year, the audit's Town run). When the sim stops reading it, or a check needs something it has not
// got, regrow it with `npm run fixture:town -w @qoti/client` rather than loosening this test.
import { readFileSync } from 'node:fs';
import { base64ToBytes, deserialize } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { readValleyFile } from './valleyFile';

describe('the Town fixture', () => {
  const bytes = readFileSync(new URL('./fixtures/town.qoti', import.meta.url));
  const state = deserialize(base64ToBytes(readValleyFile(new Uint8Array(bytes)).snapshot.data));
  const standing = (def: string) =>
    state.buildings.filter((b) => b.def === def && b.stage === 'built').length;

  it('opens as a valley file: a Town past its trial, in the Age of Steam', () => {
    expect(state.charter.rank).toBe('town');
    expect(state.trial?.status).toBe('passed');
    expect(state.era.now).toBe('steam');
    expect(state.residents.length).toBeGreaterThanOrEqual(120);
    expect(state.time.connected).toEqual([]);
  });

  it('has what the Town scene is for: a steam mill, districts and an inn', () => {
    expect(standing('steam-mill')).toBeGreaterThan(0);
    expect(standing('inn')).toBeGreaterThan(0);
    expect(state.districts.list.length).toBeGreaterThan(0);
  });
});
