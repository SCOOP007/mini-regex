#!/usr/bin/env -S tsx
import { readFileSync } from 'node:fs';
import { compile } from '../engine/index';
import type { CompileOptions } from '../engine/index';

interface CliArgs {
  pattern: string;
  text: string;
  all: boolean;
  ignoreCase: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  let ignoreCase = false;
  let all = false;
  const positional: string[] = [];
  for (const a of argv) {
    if (a === '-i' || a === '--ignore-case') ignoreCase = true;
    else if (a === '--all') all = true;
    else positional.push(a);
  }
  const pattern = positional[0] ?? '';
  const text = positional.slice(1).join(' ');
  return { pattern, text, all, ignoreCase };
}

function main(): void {
  const { pattern, text, all, ignoreCase } = parseArgs(process.argv.slice(2));

  if (!pattern) {
    console.error('Usage: mini-regex [--all] [-i] <pattern> [text...]');
    console.error('  If no text is given, it is read from stdin.');
    process.exit(1);
  }

  const options: CompileOptions = { ignoreCase };
  let matcher;
  try {
    matcher = compile(pattern, options);
  } catch (e) {
    console.error(`Parse error: ${(e as Error).message}`);
    process.exit(1);
    return;
  }

  const input = text.length > 0 ? text : readFileSync(0, 'utf8');

  if (all) {
    const matches = matcher.matchAll(input);
    console.log(`Found ${matches.length} match(es):`);
    matches.forEach((m, i) => {
      const groups =
        m.groups.length > 0 ? `  groups=${JSON.stringify(m.groups)}` : '';
      console.log(`  ${i + 1}. [${m.index}] "${m.match}"${groups}`);
    });
    return;
  }

  const m = matcher.exec(input);
  if (!m) {
    console.log('No match');
    return;
  }
  const groups = m.groups.length > 0 ? `  groups=${JSON.stringify(m.groups)}` : '';
  console.log(`Match at ${m.index}: "${m.match}"${groups}`);
}

main();
