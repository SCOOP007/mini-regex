import type { ClassItem, Node } from './types';

/**
 * Thrown when a pattern cannot be parsed. `index` points at the offending
 * character so error messages can be precise.
 */
export class ParseError extends Error {
  constructor(
    message: string,
    public readonly index: number,
  ) {
    super(`${message} (at position ${index})`);
    this.name = 'ParseError';
  }
}

/** Predefined shorthand classes used by escape sequences like `\d`, `\w`, `\s`. */
const PREDEFINED: Record<string, { negated: boolean; items: ClassItem[] }> = {
  d: { negated: false, items: [{ kind: 'range', from: '0', to: '9' }] },
  D: { negated: true, items: [{ kind: 'range', from: '0', to: '9' }] },
  w: {
    negated: false,
    items: [
      { kind: 'range', from: 'a', to: 'z' },
      { kind: 'range', from: 'A', to: 'Z' },
      { kind: 'range', from: '0', to: '9' },
      { kind: 'char', value: '_' },
    ],
  },
  W: {
    negated: true,
    items: [
      { kind: 'range', from: 'a', to: 'z' },
      { kind: 'range', from: 'A', to: 'Z' },
      { kind: 'range', from: '0', to: '9' },
      { kind: 'char', value: '_' },
    ],
  },
  s: {
    negated: false,
    items: [
      { kind: 'char', value: ' ' },
      { kind: 'char', value: '\t' },
      { kind: 'char', value: '\n' },
      { kind: 'char', value: '\r' },
      { kind: 'char', value: '\f' },
      { kind: 'char', value: '\v' },
    ],
  },
  S: {
    negated: true,
    items: [
      { kind: 'char', value: ' ' },
      { kind: 'char', value: '\t' },
      { kind: 'char', value: '\n' },
      { kind: 'char', value: '\r' },
      { kind: 'char', value: '\f' },
      { kind: 'char', value: '\v' },
    ],
  },
};

/** Recursive-descent parser for the mini-regex grammar. */
export class Parser {
  private i = 0;
  private groupCount = 0;

  constructor(private readonly src: string) {}

  /** Parse the whole pattern. Throws {@link ParseError} on syntax errors. */
  parse(): Node {
    const node = this.parseAlternation();
    if (this.i < this.src.length) {
      throw new ParseError(`Unexpected '${this.src[this.i]}'`, this.i);
    }
    return node;
  }

  /** Number of capturing groups discovered (used to size the capture array). */
  getGroupCount(): number {
    return this.groupCount;
  }

  private peek(): string | undefined {
    return this.src[this.i];
  }

  private next(): string {
    return this.src[this.i++];
  }

  private eof(): boolean {
    return this.i >= this.src.length;
  }

  private parseAlternation(): Node {
    let left = this.parseConcat();
    while (this.peek() === '|') {
      this.next();
      const right = this.parseConcat();
      left =
        left.type === 'alt'
          ? { type: 'alt', options: [...left.options, right] }
          : { type: 'alt', options: [left, right] };
    }
    return left;
  }

  private parseConcat(): Node {
    const parts: Node[] = [];
    while (!this.eof() && this.peek() !== '|' && this.peek() !== ')') {
      parts.push(this.parseQuantified());
    }
    if (parts.length === 0) return { type: 'concat', parts: [] };
    if (parts.length === 1) return parts[0];
    return { type: 'concat', parts };
  }

  private parseQuantified(): Node {
    const atom = this.parseAtom();
    const q = this.tryParseQuantifier();
    if (!q) return atom;
    return {
      type: 'repeat',
      child: atom,
      min: q.min,
      max: q.max,
      greedy: q.greedy,
    };
  }

  private tryParseQuantifier():
    | { min: number; max: number | null; greedy: boolean }
    | null {
    const c = this.peek();
    if (c === '*') {
      this.next();
      return { min: 0, max: null, greedy: this.consumeLazy() };
    }
    if (c === '+') {
      this.next();
      return { min: 1, max: null, greedy: this.consumeLazy() };
    }
    if (c === '?') {
      this.next();
      return { min: 0, max: 1, greedy: this.consumeLazy() };
    }
    if (c === '{') {
      const save = this.i;
      this.next();
      if (!this.isDigit(this.peek())) {
        this.i = save;
        return null;
      }
      const min = this.readDigits();
      let max: number | null = min;
      if (this.peek() === ',') {
        this.next();
        if (this.isDigit(this.peek())) max = this.readDigits();
        else max = null;
      }
      if (this.peek() !== '}') {
        this.i = save;
        return null;
      }
      this.next();
      return { min, max, greedy: this.consumeLazy() };
    }
    return null;
  }

  private consumeLazy(): boolean {
    if (this.peek() === '?') {
      this.next();
      return false;
    }
    return true;
  }

  private isDigit(ch?: string): boolean {
    return ch !== undefined && ch >= '0' && ch <= '9';
  }

  private readDigits(): number {
    let s = '';
    while (this.isDigit(this.peek())) s += this.next();
    return parseInt(s, 10);
  }

  private parseAtom(): Node {
    const c = this.peek();
    if (c === undefined) {
      throw new ParseError('Unexpected end of pattern', this.i);
    }
    if (c === '(') return this.parseGroup();
    if (c === '[') return this.parseClass();
    if (c === ')') throw new ParseError("Unmatched ')'", this.i);
    if (c === '*' || c === '+' || c === '?') {
      throw new ParseError(`Quantifier '${c}' without preceding token`, this.i);
    }
    if (c === '.') {
      this.next();
      return { type: 'any' };
    }
    if (c === '^') {
      this.next();
      return { type: 'anchor', kind: 'start' };
    }
    if (c === '$') {
      this.next();
      return { type: 'anchor', kind: 'end' };
    }
    if (c === '\\') return this.parseEscape();
    this.next();
    return { type: 'char', value: c };
  }

  private parseGroup(): Node {
    this.next(); // consume '('
    let capturing = true;
    if (this.peek() === '?') {
      this.next();
      const k = this.peek();
      if (k === ':') {
        this.next();
        capturing = false;
      } else {
        throw new ParseError(`Unsupported group syntax '(?${k}'`, this.i);
      }
    }
    const index = capturing ? ++this.groupCount : -1;
    const child = this.parseAlternation();
    if (this.peek() !== ')') {
      throw new ParseError("Missing closing ')'", this.i);
    }
    this.next();
    return { type: 'group', child, capturing, index };
  }

  private parseClass(): Node {
    this.next(); // consume '['
    let negated = false;
    if (this.peek() === '^') {
      this.next();
      negated = true;
    }
    const items: ClassItem[] = [];
    // A ']' immediately after '[' or '[^' is treated as a literal ']'.
    if (this.peek() === ']') {
      items.push({ kind: 'char', value: ']' });
      this.next();
    }
    while (!this.eof() && this.peek() !== ']') {
      let ch = this.next();
      if (ch === '\\') {
        const e = this.next();
        ch = this.unescapeClassChar(e);
      }
      // A '-' is a range operator unless it is the last character before ']'.
      const next = this.src[this.i];
      if (this.peek() === '-' && next !== ']' && next !== undefined) {
        this.next(); // consume '-'
        let to = this.next();
        if (to === '\\') {
          const e = this.next();
          to = this.unescapeClassChar(e);
        }
        if (to.charCodeAt(0) < ch.charCodeAt(0)) {
          throw new ParseError(`Invalid range '${ch}-${to}'`, this.i);
        }
        items.push({ kind: 'range', from: ch, to });
      } else {
        items.push({ kind: 'char', value: ch });
      }
    }
    if (this.peek() !== ']') {
      throw new ParseError("Missing closing ']'", this.i);
    }
    this.next();
    return { type: 'class', negated, items };
  }

  private unescapeClassChar(e: string): string {
    const map: Record<string, string> = {
      n: '\n',
      t: '\t',
      r: '\r',
      f: '\f',
      v: '\v',
      b: '\b',
      '0': '\0',
    };
    return map[e] ?? e;
  }

  private parseEscape(): Node {
    this.next(); // consume '\'
    if (this.eof()) {
      throw new ParseError('Trailing backslash', this.i);
    }
    const e = this.next();
    const predef = PREDEFINED[e];
    if (predef) {
      return {
        type: 'class',
        negated: predef.negated,
        items: predef.items.map((x) => ({ ...x })),
      };
    }
    // Everything else is an escaped literal (e.g. \. \$ \* \\ ).
    return { type: 'char', value: e };
  }
}
