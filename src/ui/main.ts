import { compile, toText, Parser } from '../engine/index';
import type { CompileOptions } from '../engine/index';
import './style.css';

const $ = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const patternInput = $<HTMLInputElement>('pattern');
const flagsInput = $<HTMLInputElement>('flags');
const textInput = $<HTMLTextAreaElement>('text');
const matchInfo = $<HTMLDivElement>('matchInfo');
const highlight = $<HTMLPreElement>('highlight');
const groupsBox = $<HTMLDivElement>('groups');
const astBox = $<HTMLPreElement>('ast');

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function render(): void {
  const pattern = patternInput.value;
  const flags = flagsInput.value;
  const text = textInput.value;
  const options: CompileOptions = { ignoreCase: flags.includes('i') };

  // AST panel
  try {
    const ast = new Parser(pattern).parse();
    astBox.textContent = toText(ast);
  } catch {
    astBox.textContent = '(cannot show AST – fix the pattern)';
  }

  let matcher;
  try {
    matcher = compile(pattern, options);
  } catch (e) {
    matchInfo.className = 'info error';
    matchInfo.textContent = `Parse error: ${(e as Error).message}`;
    highlight.innerHTML = escapeHtml(text) || '<span class="muted">(empty)</span>';
    groupsBox.innerHTML = '';
    return;
  }

  const matches = matcher.matchAll(text);
  const ok = matches.length > 0;

  matchInfo.className = ok ? 'info ok' : 'info none';
  matchInfo.textContent = ok
    ? `✓ ${matches.length} match(es) found`
    : '✗ no match';

  // Highlight every non-overlapping match.
  if (text.length === 0) {
    highlight.innerHTML = '<span class="muted">(type some text…)</span>';
  } else if (matches.length === 0) {
    highlight.textContent = text;
  } else {
    let html = '';
    let cursor = 0;
    for (const m of matches) {
      const end = m.index + m.match.length;
      html += escapeHtml(text.slice(cursor, m.index));
      html += `<mark>${escapeHtml(text.slice(m.index, end))}</mark>`;
      cursor = end;
    }
    html += escapeHtml(text.slice(cursor));
    highlight.innerHTML = html;
  }

  // Capture groups from the first match.
  if (matches.length > 0 && matches[0].groups.length > 0) {
    const rows = matches[0].groups
      .map(
        (g, i) =>
          `<tr><td>$${i + 1}</td><td>${g === null ? '<em>—</em>' : escapeHtml(g)}</td></tr>`,
      )
      .join('');
    groupsBox.innerHTML = `<table class="groups"><thead><tr><th>Group</th><th>Value</th></tr></thead><tbody>${rows}</tbody></table>`;
  } else {
    groupsBox.innerHTML = '<span class="muted">no capture groups</span>';
  }
}

const debounce = (() => {
  let t: number | undefined;
  return (fn: () => void) => {
    if (t !== undefined) clearTimeout(t);
    t = window.setTimeout(fn, 120);
  };
})();

for (const el of [patternInput, flagsInput, textInput]) {
  el.addEventListener('input', () => debounce(render));
}

// Seed with a friendly example.
patternInput.value = '(\\w+)@(\\w+)\\.(\\w+)';
flagsInput.value = '';
textInput.value = 'Contact alice@example.com or bob@test.org for details.';
render();
