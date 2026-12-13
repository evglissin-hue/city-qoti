// @vitest-environment happy-dom
// I2 (C4F): the village panels against the village mocks (the sim's village fixture through the
// sim's own view builders, plus a story under way, a trade log and a Charter board in progress).
import { content } from '@qoti/content';
import { TICKS_PER_DAY, type Command } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { sketchWith } from '../plans';
import { mockCharter, mockLetters, villageIds } from '../mocks/village';
import { mockVillageSession } from '../mocks/session';
import { mount, settle, typeInto, type Mounted } from '../test/dom';
import { CharterPanel, knownUnlockName } from './Charter';
import { InspectorPanel } from './Inspector';
import { LettersPanel } from './Letters';
import { NotebookPanel } from './Notebook';
import { PlansPanel } from './Plans';
import { openTo, RankUpPanel } from './RankUp';
import { AskDialog, RequestsPanel } from './Requests';
import { StoryLetterPanel } from './StoryLetter';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const last = <T extends Command['t']>(submitted: Command[], t: T) =>
  submitted.filter((c): c is Extract<Command, { t: T }> => c.t === t).pop();

describe('the Charter board and the notebook', () => {
  it('shows each goal with its lane and progress, and claims when ready', async () => {
    const { session, submitted } = mockVillageSession(0, { charter: true });
    view = await mount(h(CharterPanel, { session }));
    for (const g of mockCharter.goals) {
      const row = view.get(`goal-${g.id}`);
      expect(row.textContent).toContain(g.text);
      expect(row.querySelector(`.lane-tag.${g.lane}`)).not.toBeNull();
      expect(row.classList.contains('done')).toBe(g.done);
    }
    expect((view.get('charter-claim') as HTMLButtonElement).disabled).toBe(true);
    session.mirror.charter.value = {
      ...mockCharter,
      ready: true,
      goals: mockCharter.goals.map((g) => ({ ...g, done: true })),
    };
    await settle();
    await view.click('charter-claim');
    expect(last(submitted, 'charter.claim')).toEqual({ t: 'charter.claim' });
    await view.click('open-notebook');
    expect(session.ui.panel.value).toBe('notebook');
  });

  it('lists every innovation, brewing ones with their bar and what each brings', async () => {
    const { session } = mockVillageSession();
    view = await mount(h(NotebookPanel, { session }));
    for (const i of content.innovations) expect(view.find(`idea-${i.id}`)).not.toBeNull();
    expect(view.get('idea-cobbles').classList.contains('unlocked')).toBe(true);
    expect(view.get('idea-wheelbarrows').textContent).toContain('66%');
    expect(view.get('idea-wheelbarrows').textContent).toContain('Porters carry eight');
  });

  it('names every Charter and innovation unlock in words, never by its id', () => {
    const ids = [
      ...content.charters.flatMap((c) => c.unlocks),
      ...content.innovations.flatMap((i) => i.unlocks),
    ];
    for (const id of ids) expect(knownUnlockName(id), id).toBeTruthy();
  });

  it('celebrates a rank-up with the proclamation and what it opens', async () => {
    const { session } = mockVillageSession();
    session.ui.rankUp.value = { rank: 'village', text: '' };
    view = await mount(h(RankUpPanel, { session }));
    const text = view.get('rank-up').textContent ?? '';
    expect(text).toContain('Thistlecombe is a Village');
    expect(text).toContain('The Shops zone');
    await view.click('rank-up-close');
    expect(session.ui.rankUp.value).toBeNull();
  });
});

describe('letters', () => {
  it('lists story characters with their step and hint, and opens a letter on the desk', async () => {
    const { session } = mockVillageSession();
    view = await mount(h(LettersPanel, { session }));
    const card = view.get('story-pippa-quill');
    expect(card.textContent).toContain('Pippa Quill');
    expect(card.textContent).toContain('Step 2 of 5');
    expect(card.textContent).toContain("Forester's Lodge");
    const newest = mockLetters[mockLetters.length - 1]!;
    await view.click(`envelope-${newest.arc}-${newest.step}`);
    expect(session.ui.storyLetter.value).toEqual(newest);
    expect(session.ui.lettersRead.value.has(`${newest.arc}:${newest.step}`)).toBe(true);
  });

  it('shows a letter as a letter: salutation, lines, signature and the hint as a P.S.', async () => {
    const { session } = mockVillageSession();
    session.ui.storyLetter.value = mockLetters[mockLetters.length - 1]!;
    view = await mount(h(StoryLetterPanel, { session }));
    const text = view.get('story-letter').textContent ?? '';
    expect(text).toContain('Dear neighbors,');
    expect(text).toContain("Put a Forester's Lodge near it");
    expect(text).toContain('Pippa Quill');
    expect(view.get('letter-ps').textContent).toContain('P.S.');
    await view.click('letter-visit');
    expect(session.ui.selection.value).toEqual({ kind: 'resident', id: mockLetters[0]!.residentId });
    expect(session.ui.storyLetter.value).toBeNull();
  });
  // P7H: the card signs under a letter's own closing, and adds "Yours," only where there is none.
  it('signs under the closing a letter brings, with no second "Yours,"', async () => {
    const { session } = mockVillageSession();
    const base = mockLetters[mockLetters.length - 1]!;
    session.ui.storyLetter.value = {
      ...base,
      text: ['Dear hearts,', 'There is no rush.', 'Slowly, and gratefully,'].join('\n'),
    };
    view = await mount(h(StoryLetterPanel, { session }));
    const sign = view.get('story-letter').querySelector('.letter-signoff')!.textContent ?? '';
    expect(sign).toContain('Slowly, and gratefully,');
    expect(sign).toContain(base.from);
    expect(sign).not.toContain('Yours,');
    const text = view.get('story-letter').textContent ?? '';
    expect(text.split('Slowly, and gratefully,')).toHaveLength(2);
    expect(text.split(base.from)).toHaveLength(2);
  });

  it('signs "Yours," under a letter with no closing, and never repeats a name the letter wrote', async () => {
    const { session } = mockVillageSession();
    const base = mockLetters[mockLetters.length - 1]!;
    const given = base.from.split(' ')[0]!;
    session.ui.storyLetter.value = {
      ...base,
      text: ['Dear both,', 'Please do not let anyone sneeze.', given].join('\n'),
    };
    view = await mount(h(StoryLetterPanel, { session }));
    const el = view.get('story-letter');
    expect(el.querySelector('.letter-signoff')!.textContent).toBe(`Yours,${base.from}`);
    // The letter's own name line is not a paragraph of the body.
    expect([...el.querySelectorAll('p')].some((p) => p.textContent === given)).toBe(false);
  });
});

describe('requests', () => {
  it('lists the open requests, with withdraw for mine and done for the partner', async () => {
    const mine = mockVillageSession(0);
    view = await mount(h(RequestsPanel, { session: mine.session }));
    const id = villageIds.request;
    expect(view.get(`request-${id}`).textContent).toContain('You asked');
    expect(view.get(`request-${id}`).textContent).toContain('12 cheese at the market stall');
    await view.click(`request-withdraw-${id}`);
    expect(last(mine.submitted, 'request.resolve')).toEqual({
      t: 'request.resolve',
      id,
      status: 'withdrawn',
    });
    view.unmount();

    const theirs = mockVillageSession(1);
    view = await mount(h(RequestsPanel, { session: theirs.session }));
    expect(view.get(`request-${id}`).textContent).toContain('Ada asks');
    expect(view.get(`request-${id}`).classList.contains('for-me')).toBe(true);
    await view.click(`request-done-${id}`);
    expect(last(theirs.submitted, 'request.resolve')).toEqual({ t: 'request.resolve', id, status: 'done' });
  });

  it('asks for goods by a day at a stall, or for anything in a note', async () => {
    const { session, submitted } = mockVillageSession();
    session.ui.asking.value = true;
    view = await mount(h(AskDialog, { session }));
    expect(view.get('ask-dialog').textContent).toContain('Ask Bo');
    await view.click('ask-good-cheese');
    await view.click('ask-qty-more');
    await view.click('ask-send');
    const today = Math.floor(session.mirror.tick.value / TICKS_PER_DAY);
    expect(last(submitted, 'request.add')).toEqual({
      t: 'request.add',
      ask: { kind: 'goods', good: 'cheese', qty: 11, byDay: today + 2, at: 0 },
    });
    expect(session.ui.asking.value).toBe(false);

    session.ui.asking.value = true;
    view.unmount();
    view = await mount(h(AskDialog, { session }));
    await view.click('ask-text');
    await typeInto(view.get('ask-note'), 'More benches by the river, please.');
    await view.click('ask-send');
    expect(last(submitted, 'request.add')!.ask).toEqual({
      kind: 'text',
      text: 'More benches by the river, please.',
    });
  });
});

describe('plans', () => {
  it('shows a plan with its author, contents and thread; comments and approves', async () => {
    const { session, submitted } = mockVillageSession(0);
    view = await mount(h(PlansPanel, { session }));
    const id = villageIds.plan;
    const card = view.get(`plan-${id}`);
    expect(card.textContent).toContain('A bench by the well');
    expect(card.textContent).toContain("Bo's plan");
    expect(card.textContent).toContain('a bench');
    expect(card.textContent).toContain('Somewhere to sit');
    // Opening the book on a plan counts as seeing it.
    expect(last(submitted, 'plan.seen')).toEqual({ t: 'plan.seen', id });
    await typeInto(view.get(`plan-comment-${id}`), 'Yes, and a lantern.');
    await view.click(`plan-say-${id}`);
    expect(last(submitted, 'plan.comment')).toEqual({ t: 'plan.comment', id, text: 'Yes, and a lantern.' });
    await view.click(`plan-show-${id}`);
    expect(session.ui.planFocus.value).toBe(id);
    await view.click(`plan-approve-${id}`);
    expect(last(submitted, 'plan.approve')).toEqual({ t: 'plan.approve', id });
  });

  it("marks the author's own plan as not yet seen by the partner", async () => {
    const { session } = mockVillageSession(1);
    view = await mount(h(PlansPanel, { session }));
    expect(view.get(`plan-unseen-${villageIds.plan}`).textContent).toContain('Not yet seen by Ada');
  });

  it('sketches: names the pieces and proposes them as one plan', async () => {
    const { session, submitted } = mockVillageSession();
    view = await mount(h(PlansPanel, { session }));
    await view.click('sketch-start');
    expect(session.ui.sketch.value).toEqual({ items: [], basedOn: null });
    session.ui.sketch.value = {
      basedOn: null,
      items: [
        { cmd: { t: 'build.place', def: 'windmill', x: 50, z: 52, rot: 0 } },
        {
          cmd: {
            t: 'road.paint',
            kind: 'lane',
            tiles: [
              [50, 51],
              [51, 51],
              [52, 51],
            ],
          },
        },
      ],
    };
    await settle();
    expect(view.get('sketch-card').textContent).toContain('3 tiles of lane');
    await view.click('sketch-undo');
    expect(view.get('sketch-card').textContent).toContain('a windmill');
    await typeInto(view.get('sketch-name'), 'Bread for the south side');
    await view.click('sketch-propose');
    expect(last(submitted, 'plan.add')).toEqual({
      t: 'plan.add',
      name: 'Bread for the south side',
      items: [{ cmd: { t: 'build.place', def: 'windmill', x: 50, z: 52, rot: 0 } }],
    });
    expect(session.ui.sketch.value).toBeNull();
  });
});

describe('editing a plan in place', () => {
  it('brings the items back as ghosts, takes one out, adds one, and saves with plan.edit', async () => {
    const { session, submitted } = mockVillageSession();
    view = await mount(h(PlansPanel, { session }));
    const plan = session.mirror.plans.get(villageIds.plan)!;
    const first = plan.items.length;
    expect(first).toBeGreaterThan(0);
    await view.click(`plan-edit-${villageIds.plan}`);
    expect(session.ui.sketch.value?.basedOn).toBe(villageIds.plan);
    expect(session.ui.sketch.value?.items).toEqual(plan.items.map((i) => ({ cmd: i.cmd })));
    await view.click('edit-remove-0');
    expect(session.ui.sketch.value?.items).toHaveLength(first - 1);
    const added: Command = { t: 'decor.place', def: 'bench', fx: 3000, fz: 3000, rot: 0 };
    session.ui.sketch.value = sketchWith(session.ui.sketch.value, added);
    await settle();
    expect(session.ui.sketch.value?.items.at(-1)).toEqual({ cmd: added });
    await view.click('edit-save');
    const sent = last(submitted, 'plan.edit')!;
    expect(sent.id).toBe(villageIds.plan);
    expect(sent.items).toHaveLength(first);
    expect(sent.items.at(-1)).toEqual({ cmd: added });
    expect(session.ui.sketch.value).toBeNull();
  });

  it('Cancel leaves the plan as it was and sends nothing', async () => {
    const { session, submitted } = mockVillageSession();
    view = await mount(h(PlansPanel, { session }));
    await view.click(`plan-edit-${villageIds.plan}`);
    await view.click('edit-remove-0');
    await view.click('edit-cancel');
    expect(session.ui.sketch.value).toBeNull();
    expect(last(submitted, 'plan.edit')).toBeUndefined();
  });
});

describe('inspectors in the village', () => {
  it('a resident: partner, savings, tier and a story in letters', async () => {
    const { session } = mockVillageSession();
    session.ui.selection.value = { kind: 'resident', id: villageIds.residents[0]! };
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('resident-partner').textContent).toContain('Married to');
    expect(view.get('resident-partner').textContent).toContain('Bluebell');
    expect(view.text()).toContain('Family savings');
    expect(view.get('resident-story').textContent).toContain('Step 2 of 5'.toLowerCase());
    await view.click('resident-story-tab');
    expect(view.get('resident-family').textContent).toContain('Married to Bluebell');
    await view.click('resident-letter');
    expect(session.ui.storyLetter.value?.arc).toBe('pippa-quill');
  });

  it('a workshop in the Ledger lens: profit per work day, opening to its lines', async () => {
    const { session } = mockVillageSession();
    session.ui.lens.value = 'ledger';
    session.ui.selection.value = { kind: 'building', id: villageIds.buildings.bakery };
    view = await mount(h(InspectorPanel, { session }));
    const card = view.get('building-profit');
    expect(card.textContent).toContain('a work day');
    await view.click(card.querySelector('button')!);
    expect(view.get('building-profit').textContent).toContain('Upkeep');
    session.ui.lens.value = 'hearth';
    view.unmount();
    view = await mount(h(InspectorPanel, { session }));
    expect(view.find('building-profit')).toBeNull();
  });

  it('a grown cottage: its lot and its street style', async () => {
    const { session } = mockVillageSession();
    session.ui.selection.value = { kind: 'building', id: villageIds.buildings.grown };
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('building-lot').textContent).toContain('homes lot');
    expect(view.get('building-lot').textContent).toContain('timber');
  });
});

describe('the rank-up in a solo valley', () => {
  it('opens the new rank to one founder, and to both in a valley for two', async () => {
    const { session } = mockVillageSession();
    expect(session.target.mode).toBe('solo');
    session.ui.rankUp.value = { rank: 'village', text: '' };
    view = await mount(h(RankUpPanel, { session }));
    const alone = view.get('rank-up').textContent ?? '';
    expect(alone).toContain('Now open to you:');
    expect(alone).not.toMatch(/you both/i);
    view.unmount();
    session.target.mode = 'online';
    view = await mount(h(RankUpPanel, { session }));
    expect(view.get('rank-up').textContent).toContain('Now open to you both:');
    expect(openTo(false)).toBe('Now open to you both:');
  });
});
