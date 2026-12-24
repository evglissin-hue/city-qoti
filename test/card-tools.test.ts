// The sim names tools and books for the card on the table to open (`AskRef`, `Ask.take`), and only the
// client has any. A slip of a name would be a line that does nothing when it is clicked, so every name in
// the sources of the card's asks is looked up here among the tools, the books and the content.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';

const read = (dir: string, is: (f: string) => boolean): string =>
  readdirSync(dir)
    .filter((f) => is(f) && !f.includes('.test.'))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');

const asks = read('packages/sim/src/systems/table/asks', (f) => f.endsWith('.ts'));
const tools = read('apps/client/src/input/tools', (f) => f.endsWith('.ts'));
const books = readFileSync('apps/client/src/ui/panels/index.ts', 'utf8');

/** The first groups of every match. */
const all = (text: string, re: RegExp): string[][] => [...text.matchAll(re)].map((m) => m.slice(1));

describe('what the card names', () => {
  it('is a tool the client has, on a variant the content has', () => {
    const known = new Set(
      [...all(tools, /\bid: '([a-z-]+)'/g), ...all(tools, /roadTool\('([a-z]+)'\)/g)].flat(),
    );
    const named = all(asks, /\btool: '([a-z-]+)'(?:, variant: '([a-z-]+)')?/g);
    expect(named.length).toBeGreaterThan(20);
    const has: Record<string, (id: string) => boolean> = {
      building: (id) => content.buildingById.has(id),
      decor: (id) => content.decorById.has(id),
      zone: (id) => content.zoneById.has(id),
    };
    for (const [tool, variant] of named) {
      expect(known.has(tool!), tool).toBe(true);
      if (variant && has[tool!]) expect(has[tool!]!(variant), `${tool} ${variant}`).toBe(true);
    }
  });

  it('is a book or a card the client has', () => {
    const known = new Set(all(books, /\bid: '([a-z-]+)'/g).flat());
    const named = [...new Set(all(asks, /\bpanel: '([a-z-]+)'/g).flat())];
    expect(named.length).toBeGreaterThan(4);
    for (const id of named) expect(known.has(id), id).toBe(true);
  });
});
