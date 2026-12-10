import type { VisitMethod, VisitOutcome } from './visits';

export type FixtureVisit = {
  _id: string;
  personId: string;
  address: string;
  arrivedAt: Date;
  method: VisitMethod;
  outcome: VisitOutcome;
  title?: string;
};

const start = Date.UTC(2026, 0, 15, 10, 0, 0);

function visit(
  personId: string,
  sequence: number,
  address: string,
  minute: number,
  method: VisitMethod,
  title?: string,
): FixtureVisit {
  const outcome: VisitOutcome = address === 'storm-signal.zz' ? 'missing' : 'shown';
  return {
    _id: `seed-visit-${personId}-${String(sequence).padStart(2, '0')}`,
    personId,
    address,
    arrivedAt: new Date(start + minute * 60_000),
    method,
    outcome,
    ...(title ? { title } : {}),
  };
}

export const fixtureVisits: FixtureVisit[] = [
  visit('mira', 1, 'harbor.zz', 0, 'typed', 'Morning at the Harbor'),
  visit('mira', 2, 'tidepool.zz', 5, 'link', 'The Low Water Notebook'),
  visit('mira', 3, 'kelp.zz', 5, 'link', 'A Forest Below'),
  visit('mira', 4, 'weather.zz', 10, 'link', 'Reading the Wind'),
  visit('mira', 5, 'archive.zz', 15, 'link', 'Logs from the Breakwater'),
  visit('mira', 6, 'lantern.zz', 20, 'link', 'Lights on the Pier'),
  visit('mira', 7, 'ferry.zz', 25, 'link', 'Across the Channel'),
  visit('mira', 8, 'market.zz', 30, 'link', 'The Saturday Stalls'),
  visit('mira', 9, 'reef.zz', 35, 'link', 'Reef Census'),
  visit('mira', 10, 'observatory.zz', 40, 'link', 'Night Watch'),
  visit('mira', 11, 'harbor.zz', 45, 'link', 'Morning at the Harbor'),
  visit('mira', 12, 'tidepool.zz', 60, 'link', 'The Low Water Notebook'),

  visit('jules', 1, 'harbor.zz', 2, 'typed', 'Morning at the Harbor'),
  visit('jules', 2, 'tidepool.zz', 8, 'link', 'The Low Water Notebook'),
  visit('jules', 3, 'kelp.zz', 14, 'link', 'A Forest Below'),
  visit('jules', 4, 'weather.zz', 20, 'link', 'Reading the Wind'),
  visit('jules', 5, 'storm-signal.zz', 26, 'link'),
  visit('jules', 6, 'weather.zz', 32, 'back', 'Reading the Wind'),
  visit('jules', 7, 'archive.zz', 38, 'link', 'Logs from the Breakwater'),
  visit('jules', 8, 'ferry.zz', 44, 'link', 'Across the Channel'),
  visit('jules', 9, 'market.zz', 50, 'link', 'The Saturday Stalls'),

  visit('ren', 1, 'harbor.zz', 4, 'typed', 'Morning at the Harbor'),
  visit('ren', 2, 'weather.zz', 16, 'history', 'Reading the Wind'),
  visit('ren', 3, 'archive.zz', 28, 'link', 'Logs from the Breakwater'),
  visit('ren', 4, 'lantern.zz', 40, 'link', 'Lights on the Pier'),
  visit('ren', 5, 'archive.zz', 52, 'back', 'Logs from the Breakwater'),
  visit('ren', 6, 'lantern.zz', 58, 'forward', 'Lights on the Pier'),

  visit('ivo', 1, 'ferry.zz', 6, 'typed', 'Across the Channel'),
  visit('ivo', 2, 'market.zz', 22, 'link', 'The Saturday Stalls'),
  visit('ivo', 3, 'reef.zz', 36, 'link', 'Reef Census'),
  visit('ivo', 4, 'observatory.zz', 54, 'link', 'Night Watch'),

  visit('sana', 1, 'observatory.zz', 12, 'typed', 'Night Watch'),
];
