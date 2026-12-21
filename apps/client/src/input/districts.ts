// What the district brush and its shelf share (the shelf is UI, which may not reach into tools/).
import { content } from '@qoti/content';
import { MAX_PLACE_NAME_CHARS, type Command, type DistrictView } from '@qoti/sim';
import { INPUT_COPY } from './copy';

/** The lowest district id from 1 to the content max that no district uses, or 0 when all are in use. */
export function lowestFreeDistrictId(districts: readonly DistrictView[]): number {
  for (let id = 1; id <= content.districts.max; id++) {
    if (!districts.some((d) => d.id === id)) return id;
  }
  return 0;
}

/**
 * Asks for a new name for a district and sends it. An empty answer, or the same name, does nothing.
 * Shared by the brush's own Rename button and anything else that renames a district.
 */
export async function renameDistrict(
  prompt: (title: string, placeholder: string, max: number) => Promise<string | null>,
  submit: (cmd: Command) => number,
  district: Pick<DistrictView, 'id' | 'name'>,
): Promise<void> {
  const answer = await prompt(INPUT_COPY.districtRename(district.name), district.name, MAX_PLACE_NAME_CHARS);
  const name = answer?.trim().replace(/\s+/g, ' ') ?? '';
  if (!name || name === district.name) return;
  submit({ t: 'district.rename', id: district.id, name });
}
