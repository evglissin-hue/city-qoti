/** True when a key event is someone typing in a field, which game keys and card shortcuts leave alone. */
export function isTyping(e: Event): boolean {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}
