import type { Node } from './types';
import { Parser } from './parser';

export interface CompileOptions {
  /** Case-insensitive matching (affects literals, classes and ranges). */
  ignoreCase?: boolean;
  /** When true, `.` also matches newline characters. */
  dotAll?: boolean;
}

export interface MatchResult {
  /** Start index of the match in the input string. */
  index: number;
  /** The matched substring. */
  match: string;
  /** Capture-group values in order of opening `(`. `null` if a group did not participate. */
  groups: (string | null)[];
}

export interface Matcher {
  readonly pattern: string;
  /** Returns true if the pattern matches anywhere in `input` (search semantics). */
  test(input: string): boolean;
  /** Returns the first match anywhere in `input`, or `null`. */
  exec(input: string): MatchResult | null;
  /** Returns every non-overlapping match in `input`. */
  matchAll(input: string): MatchResult[];
}

type Caps = (readonly [number, number] | null)[];

/** Continuation passed through the matcher: "the pattern matched up to `pos`, now what?". */
type Cont = (pos: number) => boolean;

function eq(a: string, b: string, ignoreCase: boolean): boolean {
  return ignoreCase ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function classMatches(
  node: Extract<Node, { type: 'class' }>,
  ch: string,
  ignoreCase: boolean,
): boolean {
  let found = false;
  for (const item of node.items) {
    if (item.kind === 'char') {
      if (eq(ch, item.value, ignoreCase)) {
        found = true;
        break;
      }
      continue;
    }
    // range
    const c = ch.charCodeAt(0);
    if (ignoreCase) {
      const lo = item.from.toLowerCase().charCodeAt(0);
      const hi = item.to.toLowerCase().charCodeAt(0);
      const uLo = item.from.toUpperCase().charCodeAt(0);
      const uHi = item.to.toUpperCase().charCodeAt(0);
      if ((c >= lo && c <= hi) || (c >= uLo && c <= uHi) || eq(ch, item.from, true)) {
        found = true;
        break;
      }
    } else {
      const lo = item.from.charCodeAt(0);
      const hi = item.to.charCodeAt(0);
      if (c >= lo && c <= hi) {
        found = true;
        break;
      }
    }
  }
  return node.negated ? !found : found;
}

/**
 * Core backtracking matcher. Returns `true` when `node` matches the input
 * starting at `startPos` **and** the continuation `cont` also succeeds from the
 * resulting position. This "continuation-passing" style is what lets quantifiers
 * explore alternatives and backtrack naturally.
 */
function match(
  node: Node,
  input: string,
  startPos: number,
  caps: Caps,
  options: Required<CompileOptions>,
  cont: Cont,
): boolean {
  switch (node.type) {
    case 'char':
      if (startPos < input.length && eq(input[startPos], node.value, options.ignoreCase)) {
        return cont(startPos + 1);
      }
      return false;
    case 'any':
      if (startPos < input.length) {
        const ch = input[startPos];
        if (!options.dotAll && ch === '\n') return false;
        return cont(startPos + 1);
      }
      return false;
    case 'class':
      if (
        startPos < input.length &&
        classMatches(node, input[startPos], options.ignoreCase)
      ) {
        return cont(startPos + 1);
      }
      return false;
    case 'anchor':
      if (node.kind === 'start') return startPos === 0 ? cont(startPos) : false;
      return startPos === input.length ? cont(startPos) : false;
    case 'concat':
      return matchConcat(node.parts, 0, input, startPos, caps, options, cont);
    case 'alt':
      for (const opt of node.options) {
        if (match(opt, input, startPos, caps, options, cont)) return true;
      }
      return false;
    case 'group': {
      if (!node.capturing) {
        return match(node.child, input, startPos, caps, options, cont);
      }
      // Group indices are 1-based; caps is a 0-based array.
      const slot = node.index - 1;
      const save = caps[slot];
      const s = startPos;
      const ok = match(node.child, input, startPos, caps, options, (p) => {
        caps[slot] = [s, p];
        return cont(p);
      });
      if (!ok) caps[slot] = save;
      return ok;
    }
    case 'repeat':
      return matchRepeat(node, 0, input, startPos, caps, options, cont);
  }
}

function matchConcat(
  parts: Node[],
  i: number,
  input: string,
  pos: number,
  caps: Caps,
  options: Required<CompileOptions>,
  cont: Cont,
): boolean {
  if (i === parts.length) return cont(pos);
  return match(parts[i], input, pos, caps, options, (p) =>
    matchConcat(parts, i + 1, input, p, caps, options, cont),
  );
}

/**
 * Matches `node.child` repeated between `min` and `max` times (inclusive).
 * `count` is how many copies we have already consumed, ending at `pos`.
 *
 * Greedy variants try to consume *more* before accepting *fewer*; lazy variants
 * do the opposite. Zero-width repetitions are detected (`p2 === pos`) to avoid
 * infinite loops such as `(a*)*` on a non-matching input.
 */
function matchRepeat(
  node: Extract<Node, { type: 'repeat' }>,
  count: number,
  input: string,
  pos: number,
  caps: Caps,
  options: Required<CompileOptions>,
  cont: Cont,
): boolean {
  const canStop = count >= node.min;
  const canMore = node.max === null || count < node.max;

  if (node.greedy) {
    if (
      canMore &&
      match(node.child, input, pos, caps, options, (p2) =>
        p2 > pos
          ? matchRepeat(node, count + 1, input, p2, caps, options, cont)
          : cont(pos),
      )
    ) {
      return true;
    }
    if (canStop) return cont(pos);
    return false;
  }

  // lazy
  if (canStop && cont(pos)) return true;
  if (canMore) {
    return match(node.child, input, pos, caps, options, (p2) =>
      p2 > pos
        ? matchRepeat(node, count + 1, input, p2, caps, options, cont)
        : cont(pos),
    );
  }
  return false;
}

/**
 * Compile a pattern string into a reusable {@link Matcher}.
 *
 * The matcher uses backtracking (like JavaScript's regex engine, minus its
 * optimisations), which naturally supports capture groups and gives the same
 * greedy / lazy precedence as standard regex. Worst-case complexity is
 * exponential on pathological patterns, which is expected for a teaching engine.
 */
export function compile(
  pattern: string,
  options: CompileOptions = {},
): Matcher {
  const opts: Required<CompileOptions> = {
    ignoreCase: false,
    dotAll: false,
    ...options,
  };
  const parser = new Parser(pattern);
  const ast = parser.parse();
  const groupCount = parser.getGroupCount();

  const run = (
    input: string,
    startPos: number,
  ): { end: number; caps: Caps } | null => {
    const caps: Caps = new Array(groupCount).fill(null);
    let end = -1;
    match(ast, input, startPos, caps, opts, (p) => {
      end = p;
      return true;
    });
    if (end === -1) return null;
    return { end, caps };
  };

  const toResult = (
    input: string,
    start: number,
    end: number,
    caps: Caps,
  ): MatchResult => ({
    index: start,
    match: input.slice(start, end),
    groups: caps.map((g) => (g ? input.slice(g[0], g[1]) : null)),
  });

  return {
    pattern,
    test(input) {
      for (let s = 0; s <= input.length; s++) {
        if (run(input, s)) return true;
      }
      return false;
    },
    exec(input) {
      for (let s = 0; s <= input.length; s++) {
        const r = run(input, s);
        if (r) return toResult(input, s, r.end, r.caps);
      }
      return null;
    },
    matchAll(input) {
      const out: MatchResult[] = [];
      let s = 0;
      while (s <= input.length) {
        const r = run(input, s);
        if (!r) {
          s += 1;
          continue;
        }
        out.push(toResult(input, s, r.end, r.caps));
        // Avoid an infinite loop on zero-width matches by advancing at least one.
        s = r.end === s ? s + 1 : r.end;
      }
      return out;
    },
  };
}
