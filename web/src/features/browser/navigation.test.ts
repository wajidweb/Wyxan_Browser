import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createNavigationState,
  navigationReducer,
  type NavigationState,
  type ViewSnapshot,
} from './navigation.ts';

function commit(
  state: NavigationState,
  address: string,
  entryId: string,
  token = 1,
): NavigationState {
  const snapshot: ViewSnapshot = {
    kind: 'site',
    address,
    title: address,
    author: { id: 'mira', displayName: 'Mira' },
    body: [{ type: 'text', text: address }],
  };
  state = navigationReducer(state, {
    type: 'start-navigation',
    personId: 'mira',
    token,
  });
  return navigationReducer(state, {
    type: 'commit-navigation',
    personId: 'mira',
    token,
    entryId,
    snapshot,
    outgoingScroll: { x: 0, y: 0 },
  });
}

test('four-deep trail and branch loss', () => {
  let state = createNavigationState('mira');
  state = commit(state, 'harbor.zz', 'harbor', 1);
  state = commit(state, 'tidepool.zz', 'tidepool', 2);
  state = commit(state, 'kelp.zz', 'kelp', 3);
  state = commit(state, 'weather.zz', 'weather', 4);

  assert.deepEqual(
    state.trails.mira.entries.map((entry) => entry.id),
    ['home', 'harbor', 'tidepool', 'kelp', 'weather'],
  );
  assert.equal(state.trails.mira.cursor, 4);

  state = navigationReducer(state, {
    type: 'traverse',
    personId: 'mira',
    direction: 'back',
    outgoingScroll: { x: 0, y: 40 },
  });
  state = navigationReducer(state, {
    type: 'traverse',
    personId: 'mira',
    direction: 'back',
    outgoingScroll: { x: 0, y: 30 },
  });
  state = commit(state, 'lantern.zz', 'lantern', 5);

  assert.deepEqual(
    state.trails.mira.entries.map((entry) => entry.id),
    ['home', 'harbor', 'tidepool', 'lantern'],
  );
  assert.equal(state.trails.mira.cursor, 3);
});

test('failed navigation preserves bounds and forward branch', () => {
  let state = createNavigationState('mira');
  state = commit(state, 'harbor.zz', 'harbor', 1);
  state = commit(state, 'tidepool.zz', 'tidepool', 2);
  state = navigationReducer(state, {
    type: 'traverse',
    personId: 'mira',
    direction: 'back',
    outgoingScroll: { x: 0, y: 15 },
  });
  state = navigationReducer(state, {
    type: 'start-navigation',
    personId: 'mira',
    token: 3,
  });
  state = navigationReducer(state, {
    type: 'cancel-navigation',
    personId: 'mira',
    token: 3,
  });

  assert.equal(state.trails.mira.cursor, 1);
  assert.equal(state.trails.mira.entries.length, 3);
  assert.equal(state.trails.mira.pending, null);
  assert.equal(
    state.trails.mira.entries[state.trails.mira.cursor + 1].id,
    'tidepool',
  );
});

test('latest intent wins and stale callbacks cannot commit', () => {
  let state = createNavigationState('mira');
  state = navigationReducer(state, {
    type: 'start-navigation',
    personId: 'mira',
    token: 1,
  });
  state = navigationReducer(state, {
    type: 'start-navigation',
    personId: 'mira',
    token: 2,
  });
  state = navigationReducer(state, {
    type: 'commit-navigation',
    personId: 'mira',
    token: 1,
    entryId: 'stale',
    snapshot: { kind: 'missing', address: 'old.zz' },
    outgoingScroll: { x: 0, y: 0 },
  });

  assert.equal(state.trails.mira.entries.length, 1);
  assert.equal(state.trails.mira.pending?.token, 2);

  state = navigationReducer(state, {
    type: 'commit-navigation',
    personId: 'mira',
    token: 2,
    entryId: 'fresh',
    snapshot: { kind: 'missing', address: 'new.zz' },
    outgoingScroll: { x: 0, y: 0 },
  });
  assert.equal(state.trails.mira.entries[1].id, 'fresh');
});

test('repeat addresses have distinct entry IDs and per-entry scroll', () => {
  let state = createNavigationState('mira');
  state = commit(state, 'harbor.zz', 'harbor-a', 1);
  state = commit(state, 'harbor.zz', 'harbor-b', 2);

  state = navigationReducer(state, {
    type: 'save-scroll',
    personId: 'mira',
    entryId: 'harbor-a',
    scroll: { x: 0, y: 120 },
  });
  state = navigationReducer(state, {
    type: 'save-scroll',
    personId: 'mira',
    entryId: 'harbor-b',
    scroll: { x: 0, y: 330 },
  });

  assert.equal(state.trails.mira.entries[1].id, 'harbor-a');
  assert.equal(state.trails.mira.entries[1].scroll.y, 120);
  assert.equal(state.trails.mira.entries[2].scroll.y, 330);
});

test('person switch cancels pending work and keeps separate trails', () => {
  let state = createNavigationState('mira');
  state = navigationReducer(state, {
    type: 'start-navigation',
    personId: 'mira',
    token: 1,
  });
  state = navigationReducer(state, {
    type: 'switch-person',
    personId: 'jules',
  });

  assert.equal(state.selectedPersonId, 'jules');
  assert.equal(state.trails.mira.pending, null);
  assert.equal(state.trails.jules.entries[0].snapshot.kind, 'home');
});
