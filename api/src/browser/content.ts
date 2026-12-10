import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { canonicalAddress } from './address';

export type SafeNode =
  | { type: 'text'; text: string }
  | { type: 'element'; tag: SafeTag; children: SafeNode[] }
  | { type: 'link'; address: string; children: SafeNode[] };

export type SafeTag =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'p'
  | 'br'
  | 'ul'
  | 'ol'
  | 'li'
  | 'blockquote'
  | 'pre'
  | 'code'
  | 'strong'
  | 'em'
  | 'b'
  | 'i'
  | 'u'
  | 's';

export type TransformedContent = {
  title: string;
  body: SafeNode[];
  text: string;
};

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const MAX_HTML_BYTES = 64 * 1024;
const MAX_NODES = 2_000;
const MAX_DEPTH = 32;
const ALLOWED_TAGS = new Set<SafeTag>([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
]);
const BLOCKED_SUBTREES = new Set([
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'svg',
  'math',
  'template',
  'noscript',
  'form',
  'input',
  'button',
  'select',
  'option',
  'textarea',
  'video',
  'audio',
  'canvas',
  'img',
  'picture',
  'source',
  'track',
  'link',
  'meta',
]);
const BLOCK_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
]);

type ParsedNode = DefaultTreeAdapterTypes.Node;

function isElement(node: ParsedNode): node is DefaultTreeAdapterTypes.Element {
  return 'tagName' in node;
}

function childNodes(node: ParsedNode): ParsedNode[] {
  if ('content' in node) {
    return [...node.childNodes, ...node.content.childNodes];
  }
  return 'childNodes' in node ? node.childNodes : [];
}

function textContent(node: ParsedNode): string {
  if (node.nodeName === '#text' && 'value' in node) return node.value;
  return childNodes(node).map(textContent).join('');
}

function validateTreeLimits(root: ParsedNode): void {
  const pending: Array<{ node: ParsedNode; depth: number }> = [
    { node: root, depth: 0 },
  ];
  let visited = 0;

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) continue;
    visited += 1;
    if (visited > MAX_NODES || current.depth > MAX_DEPTH) {
      throw new BadRequestException({
        code: 'HTML_LIMIT_EXCEEDED',
        message: 'The submitted page is too complex to display.',
      });
    }

    for (const child of childNodes(current.node)) {
      pending.push({ node: child, depth: current.depth + 1 });
    }
  }
}

function findElement(
  root: ParsedNode,
  tagName: string,
): DefaultTreeAdapterTypes.Element | null {
  if (isElement(root) && root.tagName === tagName) return root;
  for (const child of childNodes(root)) {
    const result = findElement(child, tagName);
    if (result) return result;
  }
  return null;
}

function findBody(root: DefaultTreeAdapterTypes.Document): ParsedNode {
  return findElement(root, 'body') ?? root;
}

function attribute(
  element: DefaultTreeAdapterTypes.Element,
  name: string,
): string | undefined {
  return element.attrs.find((item) => item.name === name)?.value;
}

function reduceNodes(nodes: ParsedNode[]): SafeNode[] {
  const output: SafeNode[] = [];

  for (const node of nodes) {
    if (node.nodeName === '#text' && 'value' in node) {
      if (node.value.length > 0) output.push({ type: 'text', text: node.value });
      continue;
    }

    if (!isElement(node)) continue;
    if (node.namespaceURI !== HTML_NAMESPACE) continue;
    const tag = node.tagName;
    if (BLOCKED_SUBTREES.has(tag) || tag === 'head' || tag === 'title') continue;

    const children = reduceNodes(node.childNodes);
    if (tag === 'a') {
      const address = canonicalAddress(attribute(node, 'href') ?? '');
      if (address) output.push({ type: 'link', address, children });
      else output.push(...children);
      continue;
    }

    if (ALLOWED_TAGS.has(tag as SafeTag)) {
      output.push({ type: 'element', tag: tag as SafeTag, children });
      continue;
    }

    output.push(...children);
  }

  return output;
}

function extractText(nodes: SafeNode[]): string {
  let text = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      text += node.text;
      continue;
    }
    if (node.type === 'element' && node.tag === 'br') {
      text += '\n';
      continue;
    }
    if (node.type === 'element' && BLOCK_TAGS.has(node.tag)) text += '\n';
    text += extractText(node.children);
    if (node.type === 'element' && BLOCK_TAGS.has(node.tag)) text += '\n';
  }
  return text.replace(/[ \t\f\v]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

function compactTitle(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function transformAuthoredHtml(
  html: string,
  address: string,
): TransformedContent {
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) {
    throw new PayloadTooLargeException({
      code: 'HTML_TOO_LARGE',
      message: 'The submitted page must be 64 KiB or smaller.',
    });
  }

  const document = parse(html);
  validateTreeLimits(document);

  const titleElement = findElement(document, 'title');
  const bodyElement = findBody(document);
  const heading = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
    .map((tag) => findElement(bodyElement, tag))
    .find((element) => element !== null);
  const body = reduceNodes(childNodes(bodyElement));
  const title =
    compactTitle(titleElement ? textContent(titleElement) : '') ||
    compactTitle(heading ? textContent(heading) : '') ||
    address;

  return { title, body, text: extractText(body) };
}
