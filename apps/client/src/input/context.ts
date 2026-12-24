import type { Command, Lens, MemoriesAtStake, SeatId } from '@qoti/sim';
import type { Signal } from '@preact/signals';
import type { RenderApi } from '../render/api';
import type { FestivalDraft } from '../ui/state';
import type { Mirror } from '../state/mirror';
import type { CameraController } from './camera';

export type Selection =
  | { kind: 'building' | 'decor' | 'note' | 'resident'; id: number }
  | { kind: 'tree' | 'tile'; x: number; z: number }
  /** A place by its string id (`seats:12`, `host:40`). */
  | {
      kind: 'place';
      id: string;
      /** The card's other side: what happened there. */
      turned?: boolean;
    };

/** What tools need from the UI: messages, questions and the inspector selection. */
export interface UiApi {
  toast(text: string): void;
  confirm(text: string, ok: string, cancel: string): Promise<boolean>;
  prompt(title: string, placeholder: string, maxLength: number): Promise<string | null>;
  select(selection: Selection | null): void;
  lens(): Lens;
  /** Opens the customization panel for a building. */
  customize?(id: number): void;
  /** The grain farm the field tool paints for, if one is picked. */
  farm?(): number | null;
  setFarm?(id: number | null): void;
  /** Current selection, so tools can start from it (the field tool from a selected grain farm). */
  selection?(): Selection | null;
  /** Opens a book panel (the plan tool opens the plans book). */
  openPanel?(id: string | null): void;
  /** A one-shot tool is done and asks to be put away (back to looking). */
  leave?(): void;
  /** Draws one plan's blueprint (null clears it). */
  focusPlan?(id: number | null): void;
  /** The drafts the map tools fill for a book: the festival site and the Watch's guard points. */
  drafts?(): SeasonDrafts;
  /** What the district brush paints: a district id, a new district or the eraser. */
  districtBrush?: Signal<number | 'new' | 'erase'>;
  /** The next `count` commands are one gesture: one undo takes them all back. */
  groupNext?(count: number, label: string): void;
}

/** The festival planner's and the Watch's working copies, shared by books and tools. */
export interface SeasonDrafts {
  festival: Signal<FestivalDraft | null>;
  posture: Signal<[number, number][] | null>;
}

/** Everything a tool may touch. Tools never reach into the session directly. */
export interface ToolContext {
  mirror: Mirror;
  render: RenderApi;
  camera: CameraController;
  seat: SeatId;
  submit(cmd: Command): number;
  /** What commands would cost the places that remember, and sending one that has been asked about already. */
  stakes?(cmds: Command[]): Promise<MemoriesAtStake[]>;
  submitSure?(cmd: Command): number;
  ui: UiApi;
}
