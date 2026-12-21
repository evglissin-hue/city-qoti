// @vitest-environment happy-dom
// The note slip keeps what is typed the moment it opens. Its reset and focus run with the render
// that shows it, not a frame later: on a slow frame a quick hand has text in the field by then, and
// a late reset would wipe it and leave Send disabled.
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { BuilderNote } from './BuilderNote';
import { mockSession } from './mocks/session';
import { mount, settle, type Mounted } from './test/dom';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe('the note slip', () => {
  it('keeps text typed before the first frame after it opens', async () => {
    const { session } = mockSession();
    view = await mount(h(BuilderNote, { session }));
    session.ui.builderNoteOpen.value = true;
    // Let the render that shows the slip run, and nothing after it: no frame has passed.
    for (let i = 0; i < 4 && !view.find('builder-note-text'); i++) await Promise.resolve();
    const field = view.get('builder-note-text') as HTMLInputElement;
    field.value = 'The mill sails spin backwards';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect((view.get('builder-note-text') as HTMLInputElement).value).toBe('The mill sails spin backwards');
    expect((view.get('builder-note-send') as HTMLButtonElement).disabled).toBe(false);
  });

  it('opens empty again after a note was written and the slip closed', async () => {
    const { session } = mockSession();
    view = await mount(h(BuilderNote, { session }));
    session.ui.builderNoteOpen.value = true;
    await settle();
    const field = view.get('builder-note-text') as HTMLInputElement;
    field.value = 'Half a thought';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    session.ui.builderNoteOpen.value = false;
    await settle();
    session.ui.builderNoteOpen.value = true;
    await settle();
    expect((view.get('builder-note-text') as HTMLInputElement).value).toBe('');
  });
});
