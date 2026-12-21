import { afterEach, describe, expect, it } from 'vitest';
import type { Command } from '@qoti/sim';
import { removalRequest } from '../input/removal';
import { removeDistrictWithCare } from './districtCare';
import { mockSession } from './mocks/session';

function setup(mode: 'solo' | 'online') {
  const { session, submitted } = mockSession();
  (session as { target: unknown }).target = { valleyId: 'x', seat: 0, token: 't', mode };
  return { session, submitted };
}

afterEach(() => removalRequest.value?.resolve(null));

describe('removing a district with care', () => {
  it('asks nothing for your own district', async () => {
    const { session, submitted } = setup('online');
    expect(await removeDistrictWithCare(session, { id: 1, name: 'Mill Row', drawnBy: 0 })).toBe(true);
    expect(removalRequest.value).toBeNull();
    expect(submitted).toEqual<Command[]>([{ t: 'district.remove', id: 1 }]);
  });

  it("asks first for a partner's district, naming who drew it, and keeps it on a no", async () => {
    const { session, submitted } = setup('online');
    const done = removeDistrictWithCare(session, { id: 2, name: 'Garden Row', drawnBy: 1 });
    expect(removalRequest.value?.title).toContain('Bo');
    expect(removalRequest.value?.title).toContain('Garden Row');
    expect(submitted).toEqual([]);
    removalRequest.value!.resolve(null);
    expect(await done).toBe(false);
    expect(submitted).toEqual([]);
  });

  it("removes a partner's district once confirmed", async () => {
    const { session, submitted } = setup('online');
    const done = removeDistrictWithCare(session, { id: 2, name: 'Garden Row', drawnBy: 1 });
    removalRequest.value!.resolve('');
    expect(await done).toBe(true);
    expect(submitted).toEqual<Command[]>([{ t: 'district.remove', id: 2 }]);
  });

  it('never asks in a solo valley', async () => {
    const { session, submitted } = setup('solo');
    expect(await removeDistrictWithCare(session, { id: 2, name: 'Garden Row', drawnBy: 1 })).toBe(true);
    expect(removalRequest.value).toBeNull();
    expect(submitted).toEqual<Command[]>([{ t: 'district.remove', id: 2 }]);
  });
});
