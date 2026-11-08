const DEFAULT_MAX_LINE = 1024 * 1024;

/** Splits a byte stream into JSON values, one per line. Bad or oversized lines are dropped and counted. */
export class NdjsonSplitter {
  private buffer = '';
  private overflowing = false;
  dropped = 0;

  constructor(private readonly maxLine = DEFAULT_MAX_LINE) {}

  push(chunk: Buffer | string): unknown[] {
    this.buffer += chunk.toString();
    const values: unknown[] = [];
    let newline: number;
    while ((newline = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      if (this.overflowing) {
        this.overflowing = false;
        continue;
      }
      this.parse(line, values);
    }
    if (!this.overflowing && this.buffer.length > this.maxLine) {
      this.overflowing = true;
      this.dropped++;
    }
    if (this.overflowing) this.buffer = '';
    return values;
  }

  private parse(line: string, into: unknown[]): void {
    if (!line.trim()) return;
    try {
      into.push(JSON.parse(line));
    } catch {
      this.dropped++;
    }
  }
}
