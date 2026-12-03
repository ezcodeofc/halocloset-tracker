const signedUrlSeconds = 600;
const reuseMilliseconds = (signedUrlSeconds - 30) * 1000;
const maxEntries = 256;

type Entry = { reuseUntil: number; result: Promise<string | null>; url?: string };

export class PhotoUrls {
  private entries = new Map<string, Entry>();
  private active = true;

  constructor(
    readonly workspace: string,
    private sign: (path: string, seconds: number) => Promise<string | null>,
  ) {}

  get(path: string): Promise<string | null> {
    if (!this.active || !path.startsWith(`${this.workspace}/`)) return Promise.resolve(null);

    const now = Date.now();
    const cached = this.entries.get(path);
    this.entries.delete(path);
    if (cached && cached.reuseUntil > now) {
      this.entries.set(path, cached);
      return cached.result;
    }

    const entry: Entry = {
      reuseUntil: now + reuseMilliseconds,
      result: Promise.resolve()
        .then(() => (this.active ? this.sign(path, signedUrlSeconds) : null))
        .catch(() => null)
        .then((url) => {
          if (!this.active) return null;
          if (url) entry.url = url;
          else if (this.entries.get(path) === entry) this.entries.delete(path);
          this.trim();
          return url;
        }),
    };
    this.entries.set(path, entry);
    this.trim();
    return entry.result;
  }

  forget(path: string, url: string) {
    if (this.entries.get(path)?.url === url) this.entries.delete(path);
  }

  retire() {
    this.active = false;
    this.entries.clear();
  }

  private trim() {
    if (this.entries.size <= maxEntries) return;
    for (const [path, entry] of this.entries) {
      if (entry.url) this.entries.delete(path);
      if (this.entries.size <= maxEntries) break;
    }
  }
}
