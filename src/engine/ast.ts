import type { ClassItem, Node } from './types';

function itemText(item: ClassItem): string {
  if (item.kind === 'char') return JSON.stringify(item.value);
  return `'${item.from}'-'${item.to}'`;
}

/**
 * Pretty-print an AST node as an indented tree. Handy for the playground's
 * "AST" panel so users can see how their pattern was parsed.
 */
export function toText(node: Node, indent = 0): string {
  const pad = '  '.repeat(indent);
  switch (node.type) {
    case 'char':
      return `${pad}Char(${JSON.stringify(node.value)})`;
    case 'any':
      return `${pad}Any`;
    case 'class':
      return `${pad}Class(negated=${node.negated}, [${node.items
        .map(itemText)
        .join(', ')}])`;
    case 'anchor':
      return `${pad}Anchor(${node.kind})`;
    case 'concat':
      return (
        `${pad}Concat` +
        (node.parts.length === 0
          ? ' (empty)'
          : '\n' + node.parts.map((p) => toText(p, indent + 1)).join('\n'))
      );
    case 'alt':
      return (
        `${pad}Alt\n` +
        node.options.map((o) => toText(o, indent + 1)).join('\n')
      );
    case 'repeat':
      return (
        `${pad}Repeat{min=${node.min}, max=${node.max ?? '∞'}, greedy=${node.greedy}}\n` +
        toText(node.child, indent + 1)
      );
    case 'group':
      return (
        `${pad}Group(#${node.index}, capturing=${node.capturing})\n` +
        toText(node.child, indent + 1)
      );
  }
}
