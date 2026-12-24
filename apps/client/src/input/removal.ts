import { signal } from '@preact/signals';
import { MAP_SIZE, MAX_NOTE_CHARS, type Command, type MemoriesAtStake, type SeatId } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { INPUT_COPY } from './copy';
import { stakeQuestion } from './stakeWords';

/**
 * A question before something is taken away, answered by RemovalConfirm: your partner's handmade work, what
 * happened at a place, or both at once.
 */
export interface RemovalRequest {
  title: string;
  body: string;
  /** What the line for a reason asks, or null when nobody is owed one. */
  placeholder: string | null;
  ok: string;
  cancel: string;
  /** What the places would lose, written out under the question. */
  stake?: MemoriesAtStake[];
  /** Resolves with the optional reason ('' when none), or null when the player keeps it. */
  resolve(reason: string | null): void;
}

export const removalRequest = signal<RemovalRequest | null>(null);

/** Asks the player to confirm a removal. Any earlier open question is answered with "keep it". */
export function askRemoval(r: Omit<RemovalRequest, 'resolve'>): Promise<string | null> {
  removalRequest.value?.resolve(null);
  return new Promise((resolve) => {
    removalRequest.value = {
      ...r,
      resolve: (reason) => {
        removalRequest.value = null;
        resolve(reason);
      },
    };
  });
}

/** Who removes what: enough of a session or tool context to submit and to name the seats. */
export interface RemovalEnv {
  mirror: Mirror;
  seat: SeatId;
  submit(cmd: Command): number;
  /** What commands would cost the places that remember; absent, nobody asks. */
  stakes?(cmds: Command[]): Promise<MemoriesAtStake[]>;
  /** Sends a command that has been asked about already. */
  submitSure?(cmd: Command): number;
}

/**
 * Somebody's question, with what the place would lose asked in the same breath: one question, whose
 * answers are what is asked about the piece.
 */
export async function askBoth(
  env: Pick<RemovalEnv, 'stakes'>,
  cmd: Command,
  question: Omit<RemovalRequest, 'resolve'>,
): Promise<string | null> {
  const stake = env.stakes ? await env.stakes([cmd]) : [];
  if (stake.length === 0) return askRemoval(question);
  const lost = stakeQuestion(stake, [cmd]);
  return askRemoval({
    ...question,
    title: `${question.title} ${lost.title}`,
    ok: lost.ok,
    cancel: lost.cancel,
    stake,
  });
}

/**
 * Removes a piece, asking first when it is the partner's handmade work (decor, or a building they
 * customized) and leaving them a note with the optional reason (docs/spec/16-coop.md, Guardrails).
 * Resolves false when the player decides to keep it.
 */
export async function removeWithCare(
  env: RemovalEnv,
  piece: { builtBy: SeatId; handmade: boolean; thing: string; x: number; z: number; building?: boolean },
  cmd: Command,
): Promise<boolean> {
  if (!piece.handmade || piece.builtBy === env.seat) {
    env.submit(cmd);
    return true;
  }
  const seats = env.mirror.seats.value;
  const owner = seats.find((s) => s.seat === piece.builtBy)?.name || INPUT_COPY.partner;
  const me = seats.find((s) => s.seat === env.seat)?.name || INPUT_COPY.someone;
  const reason = await askBoth(env, cmd, {
    title: piece.building
      ? INPUT_COPY.removeBuildingTitle(owner, piece.thing)
      : INPUT_COPY.removeTitle(owner, piece.thing),
    body: INPUT_COPY.removeBody,
    placeholder: INPUT_COPY.removeReason,
    ok: INPUT_COPY.removeOk,
    cancel: INPUT_COPY.removeCancel,
  });
  if (reason === null) return false;
  (env.submitSure ?? env.submit)(cmd);
  const x = Math.max(0, Math.min(MAP_SIZE - 1, piece.x));
  const z = Math.max(0, Math.min(MAP_SIZE - 1, piece.z));
  const text = INPUT_COPY.removeNote(me, piece.thing, reason).slice(0, MAX_NOTE_CHARS);
  env.submit({ t: 'note.pin', x, z, text });
  return true;
}

/**
 * Moves a piece, asking first when it is the partner's handmade work and leaving them a note at the
 * spot it came from, with the optional reason. Resolves false when the player decides to leave it.
 * `piece.x` and `piece.z` are the OLD spot, where the note goes.
 */
export async function moveWithCare(
  env: RemovalEnv,
  piece: { builtBy: SeatId; handmade: boolean; thing: string; x: number; z: number; building?: boolean },
  cmd: Command,
): Promise<boolean> {
  if (!piece.handmade || piece.builtBy === env.seat) {
    env.submit(cmd);
    return true;
  }
  const seats = env.mirror.seats.value;
  const owner = seats.find((s) => s.seat === piece.builtBy)?.name || INPUT_COPY.partner;
  const me = seats.find((s) => s.seat === env.seat)?.name || INPUT_COPY.someone;
  const reason = await askBoth(env, cmd, {
    title: piece.building
      ? INPUT_COPY.moveBuildingTitle(owner, piece.thing)
      : INPUT_COPY.moveTitle(owner, piece.thing),
    body: INPUT_COPY.moveBody,
    placeholder: INPUT_COPY.removeReason,
    ok: INPUT_COPY.moveOk,
    cancel: INPUT_COPY.moveCancel,
  });
  if (reason === null) return false;
  (env.submitSure ?? env.submit)(cmd);
  const x = Math.max(0, Math.min(MAP_SIZE - 1, piece.x));
  const z = Math.max(0, Math.min(MAP_SIZE - 1, piece.z));
  const text = INPUT_COPY.moveNote(me, piece.thing, reason).slice(0, MAX_NOTE_CHARS);
  env.submit({ t: 'note.pin', x, z, text });
  return true;
}
