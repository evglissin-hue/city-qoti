// Where this client keeps a valley's reports for the builders (packages/protocol/src/reports.ts):
// crash reports, notes to the builders and frame times. Online, the relay's reports route with the
// seat token in an Authorization header (as the perf runs go, net/perf.ts); solo, this device's
// local storage, trimmed the same way. Nothing here ever throws: a report that cannot be kept is
// dropped, and the game goes on.
import { trimReports, type ReportInput, type StoredReport } from '@qoti/protocol';

export interface ReportTarget {
  valleyId: string;
  seat: number;
  token: string;
  mode: 'online' | 'solo';
}

export interface ReportStore {
  /** Keeps a report; false when it could not be kept (offline, refused, no room). */
  put(report: ReportInput): Promise<boolean>;
  /** Every kept report, oldest first; null when they could not be fetched. */
  list(): Promise<StoredReport[] | null>;
}

export function reportStore(target: ReportTarget, storage: Storage | null = safeLocalStorage()): ReportStore {
  return target.mode === 'online' ? new OnlineReports(target) : new SoloReports(target, storage);
}

function safeLocalStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

class OnlineReports implements ReportStore {
  constructor(private readonly target: ReportTarget) {}

  private get url(): string {
    return `/api/valleys/${this.target.valleyId}/reports`;
  }

  async put(report: ReportInput): Promise<boolean> {
    const { kind, ...body } = report;
    try {
      const res = await fetch(`${this.url}/${kind}`, {
        method: 'PUT',
        headers: { authorization: `Bearer ${this.target.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        // A page on its way out (a reload after a crash) still sends a small report.
        keepalive: kind !== 'note',
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async list(): Promise<StoredReport[] | null> {
    try {
      const res = await fetch(this.url, { headers: { authorization: `Bearer ${this.target.token}` } });
      if (!res.ok) return null;
      const reports = ((await res.json()) as { reports?: unknown }).reports;
      return Array.isArray(reports) ? (reports as StoredReport[]) : null;
    } catch {
      return null;
    }
  }
}

/**
 * Solo: on this device, per valley. A note's picture is left out here (local storage is small);
 * the note itself is kept.
 */
export class SoloReports implements ReportStore {
  constructor(
    private readonly target: ReportTarget,
    private readonly storage: Storage | null,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get key(): string {
    return `qoti.reports.v1.${this.target.valleyId}`;
  }

  private read(): StoredReport[] {
    try {
      const raw = this.storage?.getItem(this.key);
      const list: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? (list as StoredReport[]) : [];
    } catch {
      return [];
    }
  }

  put(report: ReportInput): Promise<boolean> {
    if (!this.storage) return Promise.resolve(false);
    const kept = (report.kind === 'note' ? { ...report, picture: null } : report) as ReportInput;
    const stored = { ...kept, seat: this.target.seat, created: this.now() } as StoredReport;
    try {
      this.storage.setItem(this.key, JSON.stringify(trimReports([...this.read(), stored])));
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }

  list(): Promise<StoredReport[] | null> {
    return Promise.resolve(this.storage ? this.read() : null);
  }
}
