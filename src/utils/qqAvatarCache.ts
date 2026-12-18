import { qqAvatarUrl } from "./botDisplay";

const STORAGE_KEY = "pallas_qq_avatar_cache_v1";
export const AVATAR_TTL = 24 * 60 * 60 * 1000;
export const AVATAR_REFRESH_COOLDOWN = 30 * 1000;
const FAILURE_RETRY = 5 * 60 * 1000;
const MAX_RETRY = 60 * 60 * 1000;
const MAX_ENTRIES = 128;

type Metadata = {
  version: number | null;
  successAt: number | null;
  retryAt: number;
  failures: number;
};

type Entry = {
  meta: Metadata;
  visible: number;
  listeners: Set<() => void>;
  lastManualAttempt: number | null;
  pending: boolean;
  broken: boolean;
  // Keep a reference to the decoded resource for normal browser image-cache reuse.
  image?: HTMLImageElement;
};

export function normalizeAvatarAccount(account: number | string): string {
  const value = String(account).trim();
  if (!/^\d+$/.test(value)) return "";
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? String(number) : "";
}

function source(account: string, version: number | null): string {
  const original = qqAvatarUrl(account);
  return version === null ? original : `${original}&t=${version}`;
}

function emptyMeta(): Metadata {
  return { version: null, successAt: null, retryAt: 0, failures: 0 };
}

function readMetadata(storage: Storage | undefined, now: number): Map<string, Metadata> {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return new Map();
    const finite = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
    const entries: [string, Metadata][] = [];
    for (const [account, raw] of Object.entries(parsed)) {
      if (normalizeAvatarAccount(account) !== account || !raw || typeof raw !== "object") continue;
      const record = raw as Partial<Metadata>;
      if (!(record.version === null || finite(record.version)) ||
          !(record.successAt === null || (finite(record.successAt) && record.successAt <= now)) ||
          !finite(record.retryAt) || !finite(record.failures) ||
          (record.version !== null && record.successAt === null)) continue;
      entries.push([account, { version: record.version, successAt: record.successAt,
        retryAt: Math.min(record.retryAt, now + MAX_RETRY), failures: Math.min(record.failures, 5) }]);
    }
    return new Map(entries.sort(([, a], [, b]) =>
      Math.max(b.successAt ?? 0, b.retryAt) - Math.max(a.successAt ?? 0, a.retryAt)).slice(0, MAX_ENTRIES));
  } catch {
    return new Map();
  }
}

/** One real image load per attempt; no CORS fetch, no image bytes in storage. */
function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    const settle = (success: boolean) => {
      clearTimeout(deadline);
      img.onload = null;
      img.onerror = null;
      if (!success) img.removeAttribute("src");
      resolve(success ? img : null);
    };
    // Only an active request has a deadline; no scheduling of background refreshes.
    const deadline = setTimeout(() => settle(false), 15_000);
    img.onload = () => settle(img.naturalWidth > 0);
    img.onerror = () => settle(false);
    img.src = url;
  });
}

export class QQAvatarCache {
  private readonly entries = new Map<string, Entry>();
  private readonly saved: Map<string, Metadata>;

  constructor(
    private readonly storage: Storage | undefined,
    private readonly now = () => Date.now(),
    private readonly load = loadImage,
  ) {
    this.saved = readMetadata(storage, this.now());
  }

  private entry(account: string): Entry {
    let entry = this.entries.get(account);
    if (!entry) {
      entry = { meta: this.saved.get(account) ?? emptyMeta(), visible: 0, listeners: new Set(),
        pending: false, broken: false, lastManualAttempt: null };
    }
    // In-memory LRU; active subscribers and pending loads aren't evicted.
    this.entries.delete(account);
    this.entries.set(account, entry);
    return entry;
  }

  private prune() {
    for (const [account, entry] of this.entries) {
      if (this.entries.size <= MAX_ENTRIES) break;
      if (!entry.listeners.size && !entry.visible && !entry.pending) this.entries.delete(account);
    }
  }

  private persist(account: string, meta: Metadata) {
    this.saved.delete(account);
    this.saved.set(account, meta);
    while (this.saved.size > MAX_ENTRIES) this.saved.delete(this.saved.keys().next().value!);
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.saved)));
    } catch { /* Browsers may disable or limit local storage. The in-memory cache still works. */ }
  }

  private notify(entry: Entry) {
    entry.listeners.forEach(listener => listener());
  }

  private recordFailure(account: string, entry: Entry) {
    const failures = Math.min(entry.meta.failures + 1, 5);
    entry.meta = { ...entry.meta, failures,
      retryAt: this.now() + Math.min(MAX_RETRY, FAILURE_RETRY * 2 ** (failures - 1)) };
    this.persist(account, entry.meta);
  }

  /** No TTL changes for a normal cache hit or image remount. */
  getSource(account: string): string | undefined {
    const entry = this.entries.get(account);
    const meta = entry?.meta ?? this.saved.get(account);
    if (!meta || meta.successAt === null || entry?.broken) return undefined;
    return source(account, meta.version);
  }

  subscribe(account: string, listener: () => void): () => void {
    const entry = this.entry(account);
    entry.listeners.add(listener);
    this.prune();
    return () => {
      entry.listeners.delete(listener);
      this.prune();
    };
  }

  /** Called on viewport entry / return to a visible browser document. */
  show(account: string): () => void {
    const entry = this.entry(account);
    entry.visible++;
    this.attempt(account, entry, false);
    return () => {
      entry.visible = Math.max(0, entry.visible - 1);
      this.prune();
    };
  }

  refresh(account: string): void {
    const entry = this.entries.get(normalizeAvatarAccount(account));
    if (!entry?.visible) return;
    this.attempt(normalizeAvatarAccount(account), entry, true);
  }

  /** A previously successful source may fail when the browser's own cache is cold. */
  displayError(account: string, url: string): void {
    const entry = this.entries.get(account);
    if (!entry || this.getSource(account) !== url) return;
    entry.broken = true;
    if (!entry.pending && entry.meta.retryAt <= this.now()) this.recordFailure(account, entry);
    this.notify(entry);
  }

  private attempt(account: string, entry: Entry, manual: boolean) {
    const now = this.now();
    if (!entry.visible || entry.pending || now < entry.meta.retryAt) return;
    if (manual && now - (entry.lastManualAttempt ?? -Infinity) < AVATAR_REFRESH_COOLDOWN) return;
    if (!manual && !entry.broken && entry.meta.successAt !== null && now - entry.meta.successAt < AVATAR_TTL) return;
    const version = entry.meta.successAt === null ? null : Math.max(now, (entry.meta.version ?? 0) + 1);
    const url = source(account, version);
    if (!url) return;
    entry.pending = true;
    if (manual) entry.lastManualAttempt = now;
    void Promise.resolve().then(() => this.load(url)).then(image => {
      if (!image) { this.recordFailure(account, entry); return; }
      entry.meta = { version, successAt: this.now(), retryAt: 0, failures: 0 };
      entry.broken = false;
      entry.image = image;
      this.persist(account, entry.meta);
      this.notify(entry);
    }, () => this.recordFailure(account, entry)).finally(() => {
      entry.pending = false;
      this.prune();
    });
  }
}

function browserStorage(): Storage | undefined {
  try { return typeof window === "undefined" ? undefined : window.localStorage; }
  catch { return undefined; }
}

export const qqAvatarCache = new QQAvatarCache(browserStorage());
