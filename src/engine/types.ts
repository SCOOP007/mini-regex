/**
 * AST node definitions for the mini-regex engine.
 *
 * The parser turns a pattern string into a `Node` tree. The matcher then walks
 * that tree (with backtracking) to decide whether / where the pattern matches.
 *
 * Supported constructs:
 *   - literal char, `.` (any), character classes `[...]` with ranges and negation
 *   - escapes: `\d \w \s` and their negations `\D \W \S`, plus escaped literals
 *   - anchors `^` and `$`
 *   - concatenation (implicit), alternation `|`
 *   - quantifiers `* + ?` and `{n} {n,} {n,m}`, each with greedy / lazy (`?`) variants
 *   - groups: capturing `(...)` and non-capturing `(?:...)`
 */

export type ClassItem =
  | { kind: 'char'; value: string }
  | { kind: 'range'; from: string; to: string };

export type Node =
  | { type: 'char'; value: string }
  | { type: 'any' }
  | { type: 'class'; negated: boolean; items: ClassItem[] }
  | { type: 'anchor'; kind: 'start' | 'end' }
  | { type: 'concat'; parts: Node[] }
  | { type: 'alt'; options: Node[] }
  | {
      type: 'repeat';
      child: Node;
      min: number;
      max: number | null;
      greedy: boolean;
    }
  | { type: 'group'; child: Node; capturing: boolean; index: number };
