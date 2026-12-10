import type { SafeNode } from './navigation';

export type Person = { id: string; displayName: string };

export type SiteResponse = {
  address: string;
  title: string;
  author: Person;
  body: SafeNode[];
};

export function canonicalAddress(raw: string): string | null {
  const address = raw.trim().toLowerCase();
  if (address.length === 0 || address.length > 253) return null;

  const labels = address.split('.');
  if (labels.length < 2) return null;
  if (!labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    return null;
  }
  return address;
}

function isPerson(value: unknown): value is Person {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'displayName' in value &&
    typeof value.displayName === 'string'
  );
}

function isSafeNode(value: unknown): value is SafeNode {
  if (typeof value !== 'object' || value === null || !('type' in value)) return false;
  if (value.type === 'text') return 'text' in value && typeof value.text === 'string';
  if (value.type === 'link') {
    return (
      'address' in value &&
      typeof value.address === 'string' &&
      canonicalAddress(value.address) === value.address &&
      'children' in value &&
      Array.isArray(value.children) &&
      value.children.every(isSafeNode)
    );
  }
  if (value.type === 'element') {
    return (
      'tag' in value &&
      typeof value.tag === 'string' &&
      SAFE_TAGS.has(value.tag) &&
      'children' in value &&
      Array.isArray(value.children) &&
      value.children.every(isSafeNode)
    );
  }
  return false;
}

const SAFE_TAGS = new Set([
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

export function isPersonResponse(value: unknown): value is Person {
  return isPerson(value);
}

export function isSiteResponse(value: unknown): value is SiteResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'address' in value &&
    typeof value.address === 'string' &&
    canonicalAddress(value.address) === value.address &&
    'title' in value &&
    typeof value.title === 'string' &&
    'author' in value &&
    isPerson(value.author) &&
    'body' in value &&
    Array.isArray(value.body) &&
    value.body.every(isSafeNode)
  );
}
