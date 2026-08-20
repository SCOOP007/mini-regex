import { describe, it, expect } from 'vitest';
import { compile, test, exec } from '../src/engine/index';

describe('matcher: literals and concat', () => {
  it('matches a literal', () => {
    expect(compile('a').test('a')).toBe(true);
    expect(compile('a').test('b')).toBe(false);
  });

  it('matches a concatenation anywhere in the text (search)', () => {
    const m = compile('cat');
    expect(m.test('the cat sat')).toBe(true);
    expect(m.exec('the cat sat')?.index).toBe(4);
    expect(m.test('dog')).toBe(false);
  });

  it('one-off helpers work', () => {
    expect(test('foo', 'a foo b')).toBe(true);
    expect(exec('foo', 'a foo b')?.match).toBe('foo');
  });
});

describe('matcher: alternation', () => {
  it('matches any alternative', () => {
    const m = compile('cat|dog');
    expect(m.test('a cat')).toBe(true);
    expect(m.test('a dog')).toBe(true);
    expect(m.test('a fox')).toBe(false);
  });

  it('prefers the earliest starting match', () => {
    expect(exec('a|ab', 'ab')?.match).toBe('a');
  });
});

describe('matcher: quantifiers', () => {
  it('star matches zero or more', () => {
    const m = compile('ab*');
    expect(m.exec('a')?.match).toBe('a');
    expect(m.exec('abbb')?.match).toBe('abbb');
  });

  it('plus requires at least one', () => {
    expect(compile('ab+').test('a')).toBe(false);
    expect(compile('ab+').exec('abb')?.match).toBe('abb');
  });

  it('opt matches zero or one', () => {
    expect(compile('colou?r').test('color')).toBe(true);
    expect(compile('colou?r').test('colour')).toBe(true);
    expect(compile('colou?r').test('colouur')).toBe(false);
  });

  it('{n} matches exactly n', () => {
    expect(compile('a{3}').test('aaa')).toBe(true);
    expect(compile('a{3}').test('aa')).toBe(false);
  });

  it('{n,m} matches a range', () => {
    const m = compile('a{2,3}');
    expect(m.test('aa')).toBe(true);
    expect(m.test('aaa')).toBe(true);
    expect(m.test('aaaa')).toBe(true); // 3 a's matched, 4th unmatched but search still ok
    expect(m.test('a')).toBe(false);
  });

  it('greedy takes the longest match', () => {
    expect(exec('a.*c', 'abcabc')?.match).toBe('abcabc');
  });

  it('lazy takes the shortest match', () => {
    expect(exec('a.*?c', 'abcabc')?.match).toBe('abc');
  });
});

describe('matcher: groups and captures', () => {
  it('captures a group (last iteration, matching JS semantics)', () => {
    const m = compile('(ab)+');
    expect(m.exec('abab')?.groups).toEqual(['ab']);
  });

  it('captures multiple groups', () => {
    const m = compile('(\\d+)-(\\d+)');
    const r = m.exec('id 12-34 end');
    expect(r?.groups).toEqual(['12', '34']);
  });

  it('orders captures by opening paren', () => {
    const m = compile('(a(b)c)');
    const r = m.exec('abc');
    expect(r?.groups).toEqual(['abc', 'b']);
  });

  it('non-capturing groups do not appear in results', () => {
    const m = compile('(?:x)(y)');
    expect(m.exec('xy')?.groups).toEqual(['y']);
  });

  it('records the last value for repeated captures', () => {
    const m = compile('(\\w)+');
    expect(m.exec('abc')?.groups).toEqual(['c']);
  });
});

describe('matcher: classes', () => {
  it('matches a character class', () => {
    expect(compile('[abc]').test('b')).toBe(true);
    expect(compile('[abc]').test('d')).toBe(false);
  });

  it('matches ranges', () => {
    expect(compile('[a-z]+').exec('hello12')?.match).toBe('hello');
  });

  it('negated class excludes listed chars', () => {
    expect(compile('[^0-9]').test('a')).toBe(true);
    expect(compile('[^0-9]').test('5')).toBe(false);
  });

  it('escaped shorthands', () => {
    expect(compile('\\d+').exec('ab123')?.match).toBe('123');
    expect(compile('\\w+').exec('  foo_bar!')?.match).toBe('foo_bar');
    expect(compile('\\s').test(' ')).toBe(true);
  });

  it('negated shorthands', () => {
    expect(compile('\\D+').exec('abc1')?.match).toBe('abc');
  });
});

describe('matcher: anchors', () => {
  it('^ anchors at start', () => {
    expect(compile('^abc').test('abcdef')).toBe(true);
    expect(compile('^abc').test('xabc')).toBe(false);
  });

  it('$ anchors at end', () => {
    expect(compile('abc$').test('xyzabc')).toBe(true);
    expect(compile('abc$').test('abcd')).toBe(false);
  });

  it('^ and $ together require full match', () => {
    expect(compile('^\\d+$').test('123')).toBe(true);
    expect(compile('^\\d+$').test('12a3')).toBe(false);
  });
});

describe('matcher: options', () => {
  it('ignoreCase', () => {
    expect(compile('abc', { ignoreCase: true }).test('ABC')).toBe(true);
    expect(compile('[a-z]+', { ignoreCase: true }).exec('HELLO')?.match).toBe(
      'HELLO',
    );
  });

  it('dotAll makes . match newline', () => {
    expect(compile('a.c', { dotAll: true }).test('a\nc')).toBe(true);
    expect(compile('a.c').test('a\nc')).toBe(false);
  });
});

describe('matcher: matchAll', () => {
  it('returns every non-overlapping match', () => {
    const m = compile('\\d+');
    expect(m.matchAll('a1 b22 c333').map((r) => r.match)).toEqual([
      '1',
      '22',
      '333',
    ]);
  });

  it('advances past zero-width matches without looping', () => {
    const m = compile('a*');
    const all = m.matchAll('aa b');
    expect(all.length).toBeGreaterThan(0);
  });
});

describe('matcher: edge cases', () => {
  it('empty pattern matches empty', () => {
    const m = compile('');
    expect(m.exec('abc')?.match).toBe('');
  });

  it('matches the documented email-ish example', () => {
    const m = compile('(\\w+)@(\\w+)\\.(\\w+)');
    const r = m.exec('contact: alice@example.com please');
    expect(r?.groups).toEqual(['alice', 'example', 'com']);
  });

  it('handles nested quantifiers without hanging', () => {
    const m = compile('(a*)*b');
    // 'b' alone should match (both stars match empty)
    expect(m.test('b')).toBe(true);
    expect(m.test('aaab')).toBe(true);
    expect(m.test('aaac')).toBe(false);
  });
});
