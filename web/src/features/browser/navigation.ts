export type ScrollPosition = { x: number; y: number };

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

export type SafeNode =
  | { type: 'text'; text: string }
  | { type: 'element'; tag: SafeTag; children: SafeNode[] }
  | { type: 'link'; address: string; children: SafeNode[] };

export type ViewSnapshot =
  | { kind: 'home' }
  | {
      kind: 'site';
      address: string;
      title: string;
      author: { id: string; displayName: string };
      body: SafeNode[];
    }
  | { kind: 'missing'; address: string }
  | {
      kind: 'search';
      query: string;
      results: SearchResult[];
      total: number;
      truncated: boolean;
    };

export type TrailEntry = {
  id: string;
  snapshot: ViewSnapshot;
  scroll: ScrollPosition;
};

export type SearchResult = {
  address: string;
  title: string;
  snippet: string;
};

export type PendingIntent = {
  token: number;
  personId: string;
};

export type PersonTrail = {
  entries: TrailEntry[];
  cursor: number;
  pending: PendingIntent | null;
};

export type NavigationState = {
  selectedPersonId: string;
  trails: Record<string, PersonTrail>;
};

export type NavigationAction =
  | { type: 'switch-person'; personId: string }
  | { type: 'start-navigation'; personId: string; token: number }
  | {
      type: 'commit-navigation';
      personId: string;
      token: number;
      entryId: string;
      snapshot: ViewSnapshot;
      outgoingScroll: ScrollPosition;
    }
  | { type: 'cancel-navigation'; personId: string; token: number }
  | {
      type: 'traverse';
      personId: string;
      direction: 'back' | 'forward';
      outgoingScroll: ScrollPosition;
    }
  | {
      type: 'save-scroll';
      personId: string;
      entryId: string;
      scroll: ScrollPosition;
    };

export function createTrail(entryId = 'home'): PersonTrail {
  return {
    entries: [{ id: entryId, snapshot: { kind: 'home' }, scroll: { x: 0, y: 0 } }],
    cursor: 0,
    pending: null,
  };
}

export function createNavigationState(personId: string): NavigationState {
  return {
    selectedPersonId: personId,
    trails: { [personId]: createTrail() },
  };
}

function activeTrail(state: NavigationState, personId: string): PersonTrail {
  return state.trails[personId] ?? createTrail();
}

export function navigationReducer(
  state: NavigationState,
  action: NavigationAction,
): NavigationState {
  if (action.type === 'switch-person') {
    const oldTrail = state.trails[state.selectedPersonId];
    const oldWithoutPending = oldTrail
      ? { ...oldTrail, pending: null }
      : oldTrail;
    const trail = state.trails[action.personId] ?? createTrail();

    return {
      selectedPersonId: action.personId,
      trails: {
        ...state.trails,
        ...(oldWithoutPending ? { [state.selectedPersonId]: oldWithoutPending } : {}),
        [action.personId]: trail,
      },
    };
  }

  if (action.type === 'save-scroll') {
    const trail = activeTrail(state, action.personId);
    return {
      ...state,
      trails: {
        ...state.trails,
        [action.personId]: {
          ...trail,
          entries: trail.entries.map((entry) =>
            entry.id === action.entryId ? { ...entry, scroll: action.scroll } : entry,
          ),
        },
      },
    };
  }

  const trail = activeTrail(state, action.personId);

  if (action.type === 'start-navigation') {
    return {
      ...state,
      trails: {
        ...state.trails,
        [action.personId]: {
          ...trail,
          pending: { token: action.token, personId: action.personId },
        },
      },
    };
  }

  if (action.type === 'cancel-navigation') {
    if (
      trail.pending?.token !== action.token ||
      trail.pending.personId !== action.personId
    ) {
      return state;
    }
    return {
      ...state,
      trails: {
        ...state.trails,
        [action.personId]: { ...trail, pending: null },
      },
    };
  }

  if (action.type === 'traverse') {
    const delta = action.direction === 'back' ? -1 : 1;
    const nextCursor = trail.cursor + delta;
    if (nextCursor < 0 || nextCursor >= trail.entries.length) return state;

    const entries = trail.entries.map((entry, index) =>
      index === trail.cursor ? { ...entry, scroll: action.outgoingScroll } : entry,
    );

    return {
      ...state,
      trails: {
        ...state.trails,
        [action.personId]: {
          entries,
          cursor: nextCursor,
          pending: null,
        },
      },
    };
  }

  if (action.type === 'commit-navigation') {
    if (
      trail.pending?.token !== action.token ||
      trail.pending.personId !== action.personId
    ) {
      return state;
    }

    const entries = trail.entries
      .slice(0, trail.cursor + 1)
      .map((entry, index) =>
        index === trail.cursor
          ? { ...entry, scroll: action.outgoingScroll }
          : entry,
      );
    entries.push({
      id: action.entryId,
      snapshot: action.snapshot,
      scroll: { x: 0, y: 0 },
    });

    return {
      ...state,
      trails: {
        ...state.trails,
        [action.personId]: {
          entries,
          cursor: entries.length - 1,
          pending: null,
        },
      },
    };
  }

  return state;
}
