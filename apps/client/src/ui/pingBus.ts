// A tiny shared channel for pings: the ping tool and the Alt+click menu ask for a ping here, and
// the session (which owns the connection) sends it and shows it locally.
import { signal } from '@preact/signals';

export type PingKind = 'look' | 'help' | 'build';

export interface PingMenu {
  x: number;
  z: number;
  /** Screen position for the menu, in CSS pixels. */
  sx: number;
  sy: number;
}

export const pingMenu = signal<PingMenu | null>(null);

type Sender = (x: number, z: number, kind: PingKind) => void;
let sender: Sender | null = null;

export function setPingSender(fn: Sender | null): void {
  sender = fn;
}

type NoteAsker = (x: number, z: number) => void;
let noteAsker: NoteAsker | null = null;

/** P4D: the session registers how a note is pinned (it asks for the words, then sends `note.pin`). */
export function setNoteAsker(fn: NoteAsker | null): void {
  noteAsker = fn;
}

/** Leave a note at a tile: the Alt+click menu's fourth word, where the Note tool's prompt now lives. */
export function askNote(x: number, z: number): void {
  noteAsker?.(x, z);
}

export function sendPing(x: number, z: number, kind: PingKind): void {
  sender?.(x, z, kind);
}
