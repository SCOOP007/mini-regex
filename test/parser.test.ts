import { describe, it, expect } from 'vitest';
import { Parser, ParseError } from '../src/engine/parser';
import type { Node } from '../src/engine/types';

function parse(pattern: string): Node {
  return new Parser(pattern).parse();
}

describe('parser: basic structure', () => {
  it('parses a single literal', () => {
    expect(parse('a')).toEqual({ type: 'char', value: 'a' });
  });

  it('flattens a concatenation of literals', () => {
    expect(parse('abc')).toEqual({
      type: 'concat',
      parts: [
        { type: 'char', value: 'a' },
        { type: 'char', value: 'b' },
        { type: 'char', value: 'c' },
      ],
    });
  });

  it('parses alternation with multiple options', () => {
    const node = parse('a|b|c');
    expect(node.type).toBe('alt');
    if (node.type === 'alt') expect(node.options).toHaveLength(3);
  });
});

describe('parser: quantifiers', () => {
  it('parses star as repeat 0..∞ greedy', () => {
    const node = parse('a*');
    expect(node).toEqual({
      type: 'repeat',
      child: { type: 'char', value: 'a' },
      min: 0,
      max: null,
      greedy: true,
    });
  });

  it('parses plus / opt', () => {
    expect(parse('a+')).toMatchObject({ type: 'repeat', min: 1, max: null });
    expect(parse('a?')).toMatchObject({ type: 'repeat', min: 0, max: 1 });
  });

  it('parses {n}, {n,}, {n,m}', () => {
    expect(parse('a{3}')).toMatchObject({ type: 'repeat', min: 3, max: 3 });
    expect(parse('a{2,}')).toMatchObject({ type: 'repeat', min: 2, max: null });
    expect(parse('a{1,4}')).toMatchObject({ type: 'repeat', min: 1, max: 4 });
  });

  it('parses lazy variants', () => {
    expect(parse('a*?')).toMatchObject({ type: 'repeat', greedy: false });
    expect(parse('a{2,}?')).toMatchObject({
      type: 'repeat',
      min: 2,
      max: null,
      greedy: false,
    });
  });

  it('treats a malformed { as a literal', () => {
    expect(parse('a{z}')).toMatchObject({
      type: 'concat',
      parts: [
        { type: 'char', value: 'a' },
        { type: 'char', value: '{' },
        { type: 'char', value: 'z' },
        { type: 'char', value: '}' },
      ],
    });
  });
});

describe('parser: groups', () => {
  it('numbers capturing groups by opening paren', () => {
    const node = parse('(a)(b)');
    expect(node.type).toBe('concat');
    if (node.type === 'concat') {
      expect(node.parts[0]).toMatchObject({ type: 'group', index: 1 });
      expect(node.parts[1]).toMatchObject({ type: 'group', index: 2 });
    }
  });

  it('supports non-capturing groups', () => {
    const node = parse('(?:ab)+');
    expect(node).toMatchObject({
      type: 'repeat',
      child: { type: 'group', capturing: false, index: -1 },
    });
  });

  it('nested groups get sequential indices', () => {
    const node = parse('(a(b)c)');
    expect(node).toMatchObject({ type: 'group', index: 1 });
  });
});

describe('parser: classes and escapes', () => {
  it('parses a character class with a range', () => {
    const node = parse('[a-z]');
    expect(node).toEqual({
      type: 'class',
      negated: false,
      items: [{ kind: 'range', from: 'a', to: 'z' }],
    });
  });

  it('parses negated classes', () => {
    expect(parse('[^0-9]')).toMatchObject({ type: 'class', negated: true });
  });

  it('treats ] as literal when first', () => {
    expect(parse('[]a]')).toMatchObject({
      type: 'class',
      items: [
        { kind: 'char', value: ']' },
        { kind: 'char', value: 'a' },
      ],
    });
  });

  it('expands \\d \\w \\s into classes', () => {
    expect(parse('\\d')).toMatchObject({ type: 'class' });
    expect(parse('\\w')).toMatchObject({ type: 'class' });
    expect(parse('\\s')).toMatchObject({ type: 'class' });
  });

  it('treats escaped metacharacters as literals', () => {
    expect(parse('\\.')).toEqual({ type: 'char', value: '.' });
    expect(parse('\\(')).toEqual({ type: 'char', value: '(' });
  });

  it('parses anchors', () => {
    expect(parse('^a$')).toMatchObject({
      type: 'concat',
      parts: [
        { type: 'anchor', kind: 'start' },
        { type: 'char', value: 'a' },
        { type: 'anchor', kind: 'end' },
      ],
    });
  });
});

describe('parser: errors', () => {
  it('throws on unmatched closing paren', () => {
    expect(() => parse('a)')).toThrow(ParseError);
  });

  it('throws on missing closing paren', () => {
    expect(() => parse('(a')).toThrow(ParseError);
  });

  it('throws on missing closing bracket', () => {
    expect(() => parse('[abc')).toThrow(ParseError);
  });

  it('throws on a quantifier with no preceding token', () => {
    expect(() => parse('*a')).toThrow(ParseError);
  });

  it('throws on unsupported group syntax', () => {
    expect(() => parse('(?=a)')).toThrow(ParseError);
  });
});
