/**
 * mini-regex — a tiny, dependency-free regular expression engine.
 *
 * The public surface is intentionally small:
 *   - `compile(pattern, options?)` → a reusable {@link Matcher}
 *   - convenience `test` / `exec` for one-off use
 *   - `Parser` / `ParseError` if you want to inspect the AST yourself
 */
export { compile } from './matcher';
export { Parser, ParseError } from './parser';
export { toText } from './ast';
export type { Node, ClassItem } from './types';
export type {
  Matcher,
  MatchResult,
  CompileOptions,
} from './matcher';

import { compile } from './matcher';
import type { CompileOptions, MatchResult } from './matcher';

/** One-off: does `pattern` match anywhere in `input`? */
export function test(
  pattern: string,
  input: string,
  options?: CompileOptions,
): boolean {
  return compile(pattern, options).test(input);
}

/** One-off: first match of `pattern` in `input`, or `null`. */
export function exec(
  pattern: string,
  input: string,
  options?: CompileOptions,
): MatchResult | null {
  return compile(pattern, options).exec(input);
}
