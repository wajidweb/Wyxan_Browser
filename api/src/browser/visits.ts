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

export type VisitCursor = {
  visitId: string;
  arrivedAt: Date;
};

const VISIT_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;

export function isVisitId(value: string): boolean {
  return VISIT_ID_PATTERN.test(value);
}

export function encodeVisitCursor(cursor: VisitCursor): string {
  return Buffer.from(
    JSON.stringify({
      visitId: cursor.visitId,
      arrivedAt: cursor.arrivedAt.toISOString(),
    }),
  ).toString('base64url');
}

export function decodeVisitCursor(value: string): VisitCursor | null {
  try {
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) return null;

    const parsed: unknown = JSON.parse(decoded.toString('utf8'));
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('visitId' in parsed) ||
      typeof parsed.visitId !== 'string' ||
      !isVisitId(parsed.visitId) ||
      !('arrivedAt' in parsed) ||
      typeof parsed.arrivedAt !== 'string'
    ) {
      return null;
    }

    const arrivedAt = new Date(parsed.arrivedAt);
    if (
      Number.isNaN(arrivedAt.getTime()) ||
      arrivedAt.toISOString() !== parsed.arrivedAt
    ) {
      return null;
    }

    return { visitId: parsed.visitId, arrivedAt };
  } catch {
    return null;
  }
}
