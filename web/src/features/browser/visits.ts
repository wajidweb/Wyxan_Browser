export const VISIT_METHODS = [
  'typed',
  'link',
  'back',
  'forward',
  'history',
  'search-result',
  'publish-open',
] as const;

export type VisitMethod = (typeof VISIT_METHODS)[number];
export type VisitOutcome = 'shown' | 'missing';

export type VisitReceipt = {
  visitId: string;
  personId: string;
  address: string;
  arrivedAt: string;
  method: VisitMethod;
  outcome: VisitOutcome;
  title?: string;
};

export type VisitRow = VisitReceipt;

export type VisitPage = {
  rows: VisitRow[];
  nextCursor?: string;
};

export const PENDING_VISIT_PREFIX = 'wyxan:pending-visit:';

function isCanonicalAddress(value: string): boolean {
  if (value.length === 0 || value.length > 253) return false;
  const labels = value.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isVisitReceipt(value: unknown): value is VisitReceipt {
  return (
    isRecord(value) &&
    typeof value.visitId === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value.visitId) &&
    typeof value.personId === 'string' &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(value.personId) &&
    typeof value.address === 'string' &&
    isCanonicalAddress(value.address) &&
    typeof value.arrivedAt === 'string' &&
    !Number.isNaN(Date.parse(value.arrivedAt)) &&
    new Date(value.arrivedAt).toISOString() === value.arrivedAt &&
    typeof value.method === 'string' &&
    VISIT_METHODS.includes(value.method as VisitMethod) &&
    (value.outcome === 'shown' || value.outcome === 'missing') &&
    (value.title === undefined ||
      (typeof value.title === 'string' && value.title.length <= 120))
  );
}

function isVisitRow(value: unknown): value is VisitRow {
  return (
    isVisitReceipt(value) &&
    typeof value.visitId === 'string' &&
    typeof value.personId === 'string'
  );
}

export function isVisitPage(value: unknown): value is VisitPage {
  return (
    isRecord(value) &&
    Array.isArray(value.rows) &&
    value.rows.every(isVisitRow) &&
    (value.nextCursor === undefined || typeof value.nextCursor === 'string')
  );
}
