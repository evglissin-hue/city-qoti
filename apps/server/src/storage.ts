import {
  SNAPSHOTS_KEPT,
  type ImageStorage,
  type ImageType,
  type PerfRun,
  type PerfStorage,
  type ReportStorage,
  type RoomStorage,
  type StoredImage,
  type StoredMeta,
  type StoredReport,
  type StoredSnapshot,
} from '@qoti/protocol';
import type { SeatedCommand, Turn } from '@qoti/sim';

// The schema from docs/spec/21-networking-and-saves.md, Hosting.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS turns (t INTEGER PRIMARY KEY, cmds TEXT);
CREATE TABLE IF NOT EXISTS snapshots (t INTEGER PRIMARY KEY, sim_version TEXT, label TEXT, created INTEGER, data BLOB);
CREATE TABLE IF NOT EXISTS images (entry INTEGER PRIMARY KEY, type TEXT, created INTEGER, data BLOB);
CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, created INTEGER, data TEXT);
`;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * RoomStorage on a Durable Object's SQLite database. Snapshots are stored as raw gzip bytes. C5F:
 * also the valley's Chronicle pictures (ImageStorage), capped and pruned by the protocol's storeImage.
 * V2.0: also the seats' perf runs (PerfStorage), one JSON row in `meta` under the key `perf`; the
 * protocol's handlePerf keeps them trimmed to a few per seat, so no table of their own is needed.
 * P13: also the reports (ReportStorage), a row each in `reports` (a note's picture is too big to
 * share one row with the rest), the oldest of a kind dropped past what the protocol keeps.
 */
export class SqliteStorage implements RoomStorage, ImageStorage, PerfStorage, ReportStorage {
  constructor(private readonly sql: SqlStorage) {
    sql.exec(SCHEMA);
  }

  async getMeta(): Promise<StoredMeta | null> {
    const row = this.sql.exec<{ v: string }>('SELECT v FROM meta WHERE k = ?', 'meta').toArray()[0];
    return row ? (JSON.parse(row.v) as StoredMeta) : null;
  }

  async putMeta(m: StoredMeta): Promise<void> {
    this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', 'meta', JSON.stringify(m));
  }

  async appendTurn(turn: Turn): Promise<void> {
    this.sql.exec('INSERT INTO turns (t, cmds) VALUES (?, ?)', turn.t, JSON.stringify(turn.cmds));
  }

  async turnsAfter(t: number): Promise<Turn[]> {
    return this.sql
      .exec<{ t: number; cmds: string }>('SELECT t, cmds FROM turns WHERE t > ? ORDER BY t', t)
      .toArray()
      .map((row) => ({ t: row.t, cmds: JSON.parse(row.cmds) as SeatedCommand[] }));
  }

  async putSnapshot(s: StoredSnapshot): Promise<void> {
    const bytes = fromBase64(s.data);
    this.sql.exec(
      'INSERT OR REPLACE INTO snapshots (t, sim_version, label, created, data) VALUES (?, ?, ?, ?, ?)',
      s.t,
      s.simVersion,
      s.label,
      s.created,
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    // Retention as retainSnapshots(): the latest 20, plus the newest snapshot of each season.
    if (s.label) this.sql.exec('UPDATE snapshots SET label = NULL WHERE label = ? AND t <> ?', s.label, s.t);
    this.sql.exec(
      'DELETE FROM snapshots WHERE label IS NULL AND t NOT IN (SELECT t FROM snapshots ORDER BY t DESC LIMIT ?)',
      SNAPSHOTS_KEPT,
    );
  }

  async latestSnapshot(): Promise<StoredSnapshot | null> {
    const row = this.sql
      .exec<{ t: number; sim_version: string; label: string | null; created: number; data: ArrayBuffer }>(
        'SELECT t, sim_version, label, created, data FROM snapshots ORDER BY t DESC LIMIT 1',
      )
      .toArray()[0];
    if (!row) return null;
    return {
      t: row.t,
      simVersion: row.sim_version,
      label: row.label,
      created: row.created,
      data: toBase64(new Uint8Array(row.data)),
    };
  }

  async pruneTurnsUpTo(t: number): Promise<void> {
    this.sql.exec('DELETE FROM turns WHERE t <= ?', t);
  }

  async getImage(entry: number): Promise<StoredImage | null> {
    const row = this.sql
      .exec<{ entry: number; type: string; created: number; data: ArrayBuffer }>(
        'SELECT entry, type, created, data FROM images WHERE entry = ?',
        entry,
      )
      .toArray()[0];
    return row
      ? {
          entry: row.entry,
          type: row.type as ImageType,
          created: row.created,
          data: new Uint8Array(row.data),
        }
      : null;
  }

  async putImageIfAbsent(image: StoredImage): Promise<boolean> {
    const cursor = this.sql.exec(
      'INSERT OR IGNORE INTO images (entry, type, created, data) VALUES (?, ?, ?, ?)',
      image.entry,
      image.type,
      image.created,
      image.data.buffer.slice(image.data.byteOffset, image.data.byteOffset + image.data.byteLength),
    );
    return cursor.rowsWritten > 0;
  }

  async listImages(): Promise<number[]> {
    return this.sql
      .exec<{ entry: number }>('SELECT entry FROM images ORDER BY entry')
      .toArray()
      .map((r) => r.entry);
  }

  async deleteImages(entries: number[]): Promise<void> {
    for (const e of entries) this.sql.exec('DELETE FROM images WHERE entry = ?', e);
  }

  async getPerfRuns(): Promise<PerfRun[]> {
    const row = this.sql.exec<{ v: string }>('SELECT v FROM meta WHERE k = ?', 'perf').toArray()[0];
    return row ? (JSON.parse(row.v) as PerfRun[]) : [];
  }

  async setPerfRuns(runs: PerfRun[]): Promise<void> {
    this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', 'perf', JSON.stringify(runs));
  }

  async addReport(report: StoredReport, keep: number): Promise<void> {
    this.sql.exec(
      'INSERT INTO reports (kind, created, data) VALUES (?, ?, ?)',
      report.kind,
      report.created,
      JSON.stringify(report),
    );
    this.sql.exec(
      'DELETE FROM reports WHERE kind = ? AND id NOT IN (SELECT id FROM reports WHERE kind = ? ORDER BY id DESC LIMIT ?)',
      report.kind,
      report.kind,
      keep,
    );
  }

  async listReports(): Promise<StoredReport[]> {
    return this.sql
      .exec<{ data: string }>('SELECT data FROM reports ORDER BY id')
      .toArray()
      .map((row) => JSON.parse(row.data) as StoredReport);
  }
}
