// What one seat's screen tells the other about its hands at the card table, in the presence message's
// `tool`: 'hand' at the table, 'hand:2' with the third card of its hand up. Nothing of it is state; it is
// how each sees that the other is thinking.
const AT = 'hand';

export function attention(lifted: number | null): string {
  return lifted === null ? AT : `${AT}:${lifted}`;
}

export function atCardTable(tool: string | undefined): boolean {
  return tool === AT || !!tool?.startsWith(`${AT}:`);
}

/** Which card of theirs is up, counted along their hand, or null. */
export function liftedAt(tool: string | undefined): number | null {
  if (!tool?.startsWith(`${AT}:`)) return null;
  const n = Number(tool.slice(AT.length + 1));
  return Number.isInteger(n) && n >= 0 ? n : null;
}
