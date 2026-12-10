'use client';

import { FormEvent, useEffect, useReducer, useRef, useState } from 'react';
import {
  createNavigationState,
  navigationReducer,
  type NavigationState,
  type SafeNode,
  type ScrollPosition,
  type SearchResult,
  type TrailEntry,
  type ViewSnapshot,
} from './navigation';
import { createViewerDocument } from './viewer-document';
import HistoryDrawer from './HistoryDrawer';
import { useVisitDelivery } from './useVisitDelivery';
import type { VisitMethod, VisitReceipt } from './visits';
import './browser.css';

type Person = { id: string; displayName: string };
type SiteResponse = {
  address: string;
  title: string;
  author: Person;
  body: SafeNode[];
};
type SearchResponse = {
  query: string;
  results: SearchResult[];
  total: number;
  truncated: boolean;
};
type StagedTransition = {
  token: number;
  personId: string;
  entryId: string;
  snapshot: Extract<ViewSnapshot, { kind: 'site' }>;
  transition: 'fresh' | 'traverse';
  method: VisitMethod;
  direction?: 'back' | 'forward';
  targetScroll: ScrollPosition;
};

function canonicalAddress(raw: string): string | null {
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

function isSiteResponse(value: unknown): value is SiteResponse {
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

function isSearchResponse(value: unknown): value is SearchResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'query' in value &&
    typeof value.query === 'string' &&
    'results' in value &&
    Array.isArray(value.results) &&
    value.results.every(
      (result) =>
        typeof result === 'object' &&
        result !== null &&
        'address' in result &&
        typeof result.address === 'string' &&
        canonicalAddress(result.address) === result.address &&
        'title' in result &&
        typeof result.title === 'string' &&
        'snippet' in result &&
        typeof result.snippet === 'string',
    ) &&
    'total' in value &&
    typeof value.total === 'number' &&
    Number.isInteger(value.total) &&
    value.total >= value.results.length &&
    'truncated' in value &&
    typeof value.truncated === 'boolean'
  );
}

type SafeSiteFrameProps = {
  entryId: string;
  snapshot: StagedTransition['snapshot'];
  active: boolean;
  initialScroll: ScrollPosition;
  onReady: (entryId: string, frame: HTMLIFrameElement) => void;
  onFailure: (entryId: string, message: string) => void;
  onActivate: (address: string) => void;
  onScroll: (entryId: string, scroll: ScrollPosition) => void;
};

function SafeSiteFrame({
  entryId,
  snapshot,
  active,
  initialScroll,
  onReady,
  onFailure,
  onActivate,
  onScroll,
}: SafeSiteFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const latestProps = useRef({
    onReady,
    onFailure,
    onActivate,
    onScroll,
    initialScroll,
  });
  latestProps.current = {
    onReady,
    onFailure,
    onActivate,
    onScroll,
    initialScroll,
  };

  useEffect(() => {
    const document = frameRef.current?.contentDocument;
    if (document && document.readyState !== 'loading') handleLoad();
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  function handleLoad() {
    cleanupRef.current?.();
    const frame = frameRef.current;
    const document = frame?.contentDocument;
    if (!frame || !document) {
      latestProps.current.onFailure(entryId, 'The page frame could not be opened.');
      return;
    }

    const marker = document.querySelector<HTMLMetaElement>(
      'meta[name="wyxan-viewer-entry"]',
    );
    if (marker?.content !== entryId || document.readyState === 'loading') return;

    const scroller = document.scrollingElement;
    if (!scroller) {
      latestProps.current.onFailure(entryId, 'The page frame has no scroll container.');
      return;
    }
    scroller.scrollTo(
      latestProps.current.initialScroll.x,
      latestProps.current.initialScroll.y,
    );

    const activateFromTarget = (target: EventTarget | null) => {
      const ElementConstructor = document.defaultView?.Element;
      if (!ElementConstructor || !(target instanceof ElementConstructor)) return;
      const link = target.closest<HTMLElement>('a[data-address]');
      const address = link?.dataset.address;
      if (!address) return;
      latestProps.current.onActivate(address);
    };
    const handleClick = (event: MouseEvent) => {
      const ElementConstructor = document.defaultView?.Element;
      if (!ElementConstructor || !(event.target instanceof ElementConstructor)) return;
      if (!event.target.closest('a[data-address]')) return;
      event.preventDefault();
      activateFromTarget(event.target);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      const ElementConstructor = document.defaultView?.Element;
      if (!ElementConstructor || !(event.target instanceof ElementConstructor)) return;
      if (!event.target.closest('a[data-address]')) return;
      event.preventDefault();
      activateFromTarget(event.target);
    };
    const handleScroll = () => {
      latestProps.current.onScroll(entryId, {
        x: scroller.scrollLeft,
        y: scroller.scrollTop,
      });
    };

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    cleanupRef.current = () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
      scroller.removeEventListener('scroll', handleScroll);
    };
    latestProps.current.onReady(entryId, frame);
  }

  return (
    <iframe
      ref={frameRef}
      key={entryId}
      className={`site-frame ${active ? 'site-frame-active' : 'site-frame-staged'}`}
      title={`${snapshot.title} at ${snapshot.address}`}
      sandbox="allow-same-origin"
      srcDoc={createViewerDocument(entryId, snapshot)}
      aria-hidden={!active}
      tabIndex={active ? 0 : -1}
      onLoad={handleLoad}
    />
  );
}

export default function BrowserWorkspace() {
  const [navigation, dispatch] = useReducer(
    navigationReducer,
    'mira',
    createNavigationState,
  );
  const [people, setPeople] = useState<Person[]>([]);
  const [peopleError, setPeopleError] = useState('');
  const [draft, setDraft] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [status, setStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [staged, setStaged] = useState<StagedTransition | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const searchResultsRef = useRef<HTMLDivElement>(null);
  const tokenRef = useRef(0);
  const entryOrdinalRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const activeIntentRef = useRef<{ token: number; personId: string } | null>(null);
  const frameByEntryId = useRef(new Map<string, HTMLIFrameElement>());
  const navigationRef = useRef<NavigationState>(navigation);
  navigationRef.current = navigation;

  const person = navigation.selectedPersonId;
  const personName =
    people.find((candidate) => candidate.id === person)?.displayName ?? person;
  const visitDelivery = useVisitDelivery(() => {
    setHistoryRevision((revision) => revision + 1);
  });
  const trail = navigation.trails[person] ?? {
    entries: [],
    cursor: 0,
    pending: null,
  };
  const activeEntry: TrailEntry | undefined = trail.entries[trail.cursor];
  const activeSnapshot = activeEntry?.snapshot;
  const activeSite =
    activeSnapshot?.kind === 'site' ? activeSnapshot : undefined;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadPeople() {
      try {
        const response = await fetch('/api/people', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`People request failed (${response.status}).`);
        const value: unknown = await response.json();
        if (!Array.isArray(value) || !value.every(isPerson)) {
          throw new Error('The people response has an invalid shape.');
        }
        if (!active) return;
        setPeople(value);
        setPeopleError('');
        if (!value.some((candidate) => candidate.id === navigationRef.current.selectedPersonId)) {
          const firstPerson = value[0];
          if (firstPerson) {
            dispatch({ type: 'switch-person', personId: firstPerson.id });
          }
        }
      } catch (error) {
        if (!active || (error instanceof Error && error.name === 'AbortError')) return;
        setPeopleError(
          error instanceof Error ? error.message : 'Could not load the reader list.',
        );
      }
    }

    void loadPeople();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!activeEntry || !contentRef.current) return;
    if (activeEntry.snapshot.kind === 'search') {
      searchResultsRef.current?.scrollTo({
        left: activeEntry.scroll.x,
        top: activeEntry.scroll.y,
      });
      setSearchDraft(activeEntry.snapshot.query);
    } else if (activeEntry.snapshot.kind !== 'site') {
      contentRef.current.scrollTo({
        left: activeEntry.scroll.x,
        top: activeEntry.scroll.y,
      });
    }
    if (activeEntry.snapshot.kind === 'site' || activeEntry.snapshot.kind === 'missing') {
      setDraft(activeEntry.snapshot.address);
    } else {
      setDraft('');
    }
  }, [activeEntry?.id]);

  useEffect(() => {
    if (!staged) return;
    const timer = setTimeout(() => {
      handleFrameFailure(staged.entryId, 'The page frame took too long to become ready.');
    }, 8_000);
    return () => clearTimeout(timer);
  }, [staged?.entryId]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      frameByEntryId.current.clear();
    },
    [],
  );

  function makeEntryId(address: string): string {
    entryOrdinalRef.current += 1;
    return `${address}-${entryOrdinalRef.current}-${Date.now().toString(36)}`;
  }

  function recordVisit(
    snapshot: ViewSnapshot,
    method: VisitMethod,
    personId: string,
  ) {
    if (snapshot.kind !== 'site' && snapshot.kind !== 'missing') return;
    const receipt: VisitReceipt = {
      visitId: crypto.randomUUID(),
      personId,
      address: snapshot.address,
      arrivedAt: new Date().toISOString(),
      method,
      outcome: snapshot.kind === 'site' ? 'shown' : 'missing',
      ...(snapshot.kind === 'site' ? { title: snapshot.title } : {}),
    };
    visitDelivery.enqueue(receipt);
  }

  function captureScroll(entry: TrailEntry | undefined): ScrollPosition {
    if (!entry) return { x: 0, y: 0 };
    if (entry.snapshot.kind === 'site') {
      const scroller = frameByEntryId.current.get(entry.id)?.contentDocument?.scrollingElement;
      if (scroller) return { x: scroller.scrollLeft, y: scroller.scrollTop };
    }
    if (entry.snapshot.kind === 'search' && searchResultsRef.current) {
      return {
        x: searchResultsRef.current.scrollLeft,
        y: searchResultsRef.current.scrollTop,
      };
    }
    return {
      x: contentRef.current?.scrollLeft ?? 0,
      y: contentRef.current?.scrollTop ?? 0,
    };
  }

  function cancelPending() {
    abortRef.current?.abort();
    abortRef.current = null;
    activeIntentRef.current = null;
    setStaged(null);
    for (const entryId of frameByEntryId.current.keys()) {
      if (entryId !== activeEntry?.id) frameByEntryId.current.delete(entryId);
    }
    if (trail.pending) {
      dispatch({
        type: 'cancel-navigation',
        personId: person,
        token: trail.pending.token,
      });
    }
  }

  function commitImmediate(
    token: number,
    destination: ViewSnapshot,
    outgoingScroll: ScrollPosition,
    method?: VisitMethod,
    personId = person,
  ) {
    dispatch({
      type: 'commit-navigation',
      personId: person,
      token,
      entryId: makeEntryId(
        destination.kind === 'missing' ? destination.address : 'search',
      ),
      snapshot: destination,
      outgoingScroll,
    });
    if (method) recordVisit(destination, method, personId);
    frameByEntryId.current.clear();
    activeIntentRef.current = null;
    abortRef.current = null;
    setIsLoading(false);
    setStatus('');
  }

  async function resolveAddress(address: string, signal: AbortSignal): Promise<ViewSnapshot> {
    const response = await fetch(`/api/sites/${encodeURIComponent(address)}`, {
      cache: 'no-store',
      signal,
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      if (
        response.status === 404 &&
        typeof payload === 'object' &&
        payload !== null &&
        'code' in payload &&
        payload.code === 'SITE_NOT_FOUND'
      ) {
        return { kind: 'missing', address };
      }
      const message =
        typeof payload === 'object' &&
        payload !== null &&
        'message' in payload &&
        typeof payload.message === 'string'
          ? payload.message
          : `Site request failed (${response.status}).`;
      throw new Error(message);
    }
    if (!isSiteResponse(payload)) {
      throw new Error('The site response has an invalid shape.');
    }
    return {
      kind: 'site',
      address: payload.address,
      title: payload.title,
      author: payload.author,
      body: payload.body,
    };
  }

  async function resolveSearch(query: string, signal: AbortSignal): Promise<ViewSnapshot> {
    const response = await fetch(`/api/search?${new URLSearchParams({ q: query })}`, {
      cache: 'no-store',
      signal,
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof payload === 'object' &&
        payload !== null &&
        'message' in payload &&
        typeof payload.message === 'string'
          ? payload.message
          : `Search request failed (${response.status}).`;
      throw new Error(message);
    }
    if (!isSearchResponse(payload) || payload.query !== query) {
      throw new Error('The search response has an invalid shape.');
    }
    return {
      kind: 'search',
      query,
      results: payload.results,
      total: payload.total,
      truncated: payload.truncated,
    };
  }

  function beginFreshNavigation(statusMessage: string) {
    abortRef.current?.abort();
    setStaged(null);
    for (const entryId of frameByEntryId.current.keys()) {
      if (entryId !== activeEntry?.id) frameByEntryId.current.delete(entryId);
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const token = ++tokenRef.current;
    activeIntentRef.current = { token, personId: person };
    dispatch({ type: 'start-navigation', personId: person, token });
    setIsLoading(true);
    setStatus(statusMessage);
    return { token, controller };
  }

  function startNavigation(rawAddress: string, method: VisitMethod = 'typed') {
    const address = canonicalAddress(rawAddress);
    if (!address) {
      abortRef.current?.abort();
      activeIntentRef.current = null;
      setStaged(null);
      for (const entryId of frameByEntryId.current.keys()) {
        if (entryId !== activeEntry?.id) frameByEntryId.current.delete(entryId);
      }
      if (trail.pending) {
        dispatch({
          type: 'cancel-navigation',
          personId: person,
          token: trail.pending.token,
        });
      }
      setIsLoading(false);
      setStatus('Enter a valid address, such as tidepool.zz.');
      return;
    }

    const { token, controller } = beginFreshNavigation('Loading...');
    setDraft(address);

    void resolveAddress(address, controller.signal)
      .then((snapshot) => {
        if (
          activeIntentRef.current?.token !== token ||
          activeIntentRef.current.personId !== person
        ) {
          return;
        }
        if (snapshot.kind === 'site') {
          setStaged({
            token,
            personId: person,
            entryId: makeEntryId(snapshot.address),
            snapshot,
            transition: 'fresh',
            method,
            targetScroll: { x: 0, y: 0 },
          });
          return;
        }
        commitImmediate(token, snapshot, captureScroll(activeEntry), method, person);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        if (activeIntentRef.current?.token !== token) return;
        dispatch({ type: 'cancel-navigation', personId: person, token });
        activeIntentRef.current = null;
        abortRef.current = null;
        setIsLoading(false);
        setStatus(error instanceof Error ? error.message : 'Could not load this address.');
      });
  }

  function startSearch(query: string) {
    const { token, controller } = beginFreshNavigation('Searching...');
    void resolveSearch(query, controller.signal)
      .then((snapshot) => {
        if (
          activeIntentRef.current?.token !== token ||
          activeIntentRef.current.personId !== person
        ) {
          return;
        }
        commitImmediate(token, snapshot, captureScroll(activeEntry));
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        if (activeIntentRef.current?.token !== token) return;
        dispatch({ type: 'cancel-navigation', personId: person, token });
        activeIntentRef.current = null;
        abortRef.current = null;
        setIsLoading(false);
        setStatus(error instanceof Error ? error.message : 'Could not search these pages.');
      });
  }

  function submitAddress(event: FormEvent) {
    event.preventDefault();
    startNavigation(draft);
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    startSearch(searchDraft);
  }

  function traverse(direction: 'back' | 'forward') {
    if (staged?.transition === 'traverse') return;
    const currentTrail = navigation.trails[person];
    if (!currentTrail) return;
    const delta = direction === 'back' ? -1 : 1;
    const targetIndex = currentTrail.cursor + delta;
    if (targetIndex < 0 || targetIndex >= currentTrail.entries.length) return;

    cancelPending();
    setIsLoading(false);
    setStatus('');
    const targetEntry = currentTrail.entries[targetIndex];
    if (!targetEntry) return;

    if (targetEntry.snapshot.kind === 'site') {
      const token = ++tokenRef.current;
      setStaged({
        token,
        personId: person,
        entryId: targetEntry.id,
        snapshot: targetEntry.snapshot,
        transition: 'traverse',
        method: direction,
        direction,
        targetScroll: targetEntry.scroll,
      });
      setIsLoading(true);
      setStatus('Restoring page...');
      return;
    }

    const outgoingScroll = captureScroll(
      currentTrail.entries[currentTrail.cursor],
    );
    dispatch({
      type: 'traverse',
      personId: person,
      direction,
      outgoingScroll,
    });
    recordVisit(targetEntry.snapshot, direction, person);
    frameByEntryId.current.clear();
  }

  function switchPerson(nextPersonId: string) {
    abortRef.current?.abort();
    abortRef.current = null;
    activeIntentRef.current = null;
    setStaged(null);
    frameByEntryId.current.clear();
    setDraft('');
    setStatus('');
    setIsLoading(false);
    dispatch({ type: 'switch-person', personId: nextPersonId });
  }

  function handleFrameReady(entryId: string, frame: HTMLIFrameElement) {
    frameByEntryId.current.set(entryId, frame);
    const current = staged;
    if (!current || current.entryId !== entryId) return;
    if (
      current.personId !== navigationRef.current.selectedPersonId ||
      activeIntentRef.current?.token !== current.token && current.transition === 'fresh'
    ) {
      return;
    }

    if (current.transition === 'fresh') {
      dispatch({
        type: 'commit-navigation',
        personId: current.personId,
        token: current.token,
        entryId: current.entryId,
        snapshot: current.snapshot,
        outgoingScroll: captureScroll(activeEntry),
      });
      recordVisit(current.snapshot, current.method, current.personId);
      for (const entryId of frameByEntryId.current.keys()) {
        if (entryId !== current.entryId) frameByEntryId.current.delete(entryId);
      }
      activeIntentRef.current = null;
    } else if (current.direction) {
      const currentTrail = navigationRef.current.trails[current.personId];
      dispatch({
        type: 'traverse',
        personId: current.personId,
        direction: current.direction,
        outgoingScroll: captureScroll(
          currentTrail?.entries[currentTrail.cursor],
        ),
      });
      recordVisit(current.snapshot, current.method, current.personId);
      for (const entryId of frameByEntryId.current.keys()) {
        if (entryId !== current.entryId) frameByEntryId.current.delete(entryId);
      }
    }
    setStaged(null);
    abortRef.current = null;
    setIsLoading(false);
    setStatus('');
  }

  function handleFrameFailure(entryId: string, message: string) {
    if (staged?.entryId !== entryId) return;
    if (staged.transition === 'fresh') {
      dispatch({
        type: 'cancel-navigation',
        personId: staged.personId,
        token: staged.token,
      });
      activeIntentRef.current = null;
    }
    frameByEntryId.current.delete(entryId);
    abortRef.current = null;
    setStaged(null);
    setIsLoading(false);
    setStatus(message);
  }

  function saveEntryScroll(entryId: string, scroll: ScrollPosition) {
    const current = navigationRef.current;
    const currentTrail = current.trails[current.selectedPersonId];
    if (currentTrail?.entries[currentTrail.cursor]?.id !== entryId) return;
    dispatch({
      type: 'save-scroll',
      personId: current.selectedPersonId,
      entryId,
      scroll,
    });
  }

  const backDisabled = trail.cursor <= 0 || staged?.transition === 'traverse';
  const forwardDisabled =
    trail.cursor >= trail.entries.length - 1 ||
    staged?.transition === 'traverse';
  const stagedIsDifferent = staged?.entryId !== activeEntry?.id;

  return (
    <main className="browser-shell">
      <header className="browser-chrome">
        <div className="brand">SMALL WEB</div>
        <label className="identity">
          Browsing as
          <select
            value={person}
            onChange={(event) => switchPerson(event.target.value)}
            disabled={people.length === 0}
          >
            {people.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.displayName}
              </option>
            ))}
          </select>
        </label>
      </header>

      <nav className="navigation-bar" aria-label="Browser controls">
        <button type="button" onClick={() => traverse('back')} disabled={backDisabled}>
          Back
        </button>
        <button type="button" onClick={() => traverse('forward')} disabled={forwardDisabled}>
          Forward
        </button>
        <form className="address-form" onSubmit={submitAddress}>
          <input
            aria-label="Address"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="tidepool.zz"
          />
          <button type="submit">Go</button>
        </form>
        <button
          type="button"
          onClick={() => setHistoryOpen((open) => !open)}
          aria-expanded={historyOpen}
          disabled={people.length === 0}
        >
          History
        </button>
      </nav>

      {(status || peopleError) && (
        <div className="status" role="status">
          {status || peopleError}
        </div>
      )}

      <div className="search-toolbar">
        <form className="search-form" onSubmit={submitSearch}>
          <input
            aria-label="Search body and titles"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Search page text"
          />
          <button type="submit">Search</button>
        </form>
      </div>

      <div
        className={`viewer ${activeSite ? 'viewer-with-site' : ''}`}
        ref={contentRef}
        onScroll={() => {
          if (
            !activeEntry ||
            activeEntry.snapshot.kind === 'site' ||
            activeEntry.snapshot.kind === 'search'
          ) {
            return;
          }
          saveEntryScroll(activeEntry.id, {
            x: contentRef.current?.scrollLeft ?? 0,
            y: contentRef.current?.scrollTop ?? 0,
          });
        }}
      >
        {activeSnapshot?.kind === 'home' || !activeSnapshot ? (
          <section className="page home-page">
            <p className="eyebrow">Welcome to the fictional web</p>
            <h1>Choose a place to begin</h1>
            <p>Start from Harbor and follow the links through the web.</p>
            <div className="quick-links">
              {['harbor.zz', 'tidepool.zz', 'kelp.zz', 'weather.zz'].map((address) => (
                <button
                  key={address}
                  type="button"
                  onClick={() => startNavigation(address, 'link')}
                >
                  {address}
                </button>
              ))}
            </div>
          </section>
        ) : activeSnapshot.kind === 'missing' ? (
          <section className="page missing-page">
            <p className="eyebrow">Nowhere</p>
            <h1>{activeSnapshot.address}</h1>
            <p>No page has been published at this address.</p>
          </section>
        ) : activeSnapshot.kind === 'search' ? (
          <section className="page search-page">
            <p className="eyebrow">Search</p>
            <h1>{activeSnapshot.query}</h1>
            <p>
              {activeSnapshot.total === 0
                ? 'No pages matched these words.'
                : `${activeSnapshot.total} result${activeSnapshot.total === 1 ? '' : 's'}`}
              {activeSnapshot.truncated ? ' · Showing the first 50. Refine your search for more.' : ''}
            </p>
            <div
              className="search-results"
              ref={searchResultsRef}
              onScroll={() => {
                if (!activeEntry || activeEntry.snapshot.kind !== 'search') return;
                saveEntryScroll(activeEntry.id, {
                  x: searchResultsRef.current?.scrollLeft ?? 0,
                  y: searchResultsRef.current?.scrollTop ?? 0,
                });
              }}
            >
              {activeSnapshot.results.map((result) => (
                <button
                  type="button"
                  className="search-result"
                  key={result.address}
                  onClick={() => startNavigation(result.address, 'search-result')}
                >
                  <span className="search-result-title">{result.title}</span>
                  <span className="search-result-address">{result.address}</span>
                  <span className="search-result-snippet">{result.snippet}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {activeEntry && activeSite && (
          <SafeSiteFrame
            key={activeEntry.id}
            entryId={activeEntry.id}
            snapshot={activeSite}
            active
            initialScroll={activeEntry.scroll}
            onReady={handleFrameReady}
            onFailure={handleFrameFailure}
            onActivate={(address) => startNavigation(address, 'link')}
            onScroll={saveEntryScroll}
          />
        )}
        {staged?.snapshot && stagedIsDifferent && (
          <SafeSiteFrame
            key={staged.entryId}
            entryId={staged.entryId}
            snapshot={staged.snapshot}
            active={false}
            initialScroll={staged.targetScroll}
            onReady={handleFrameReady}
            onFailure={handleFrameFailure}
            onActivate={(address) => startNavigation(address, 'link')}
            onScroll={saveEntryScroll}
          />
        )}
      </div>
      {historyOpen && (
        <HistoryDrawer
          personId={person}
          personName={personName}
          refreshToken={historyRevision}
          onClose={() => setHistoryOpen(false)}
          onOpenAddress={(address) => {
            setHistoryOpen(false);
            startNavigation(address, 'history');
          }}
        />
      )}
      {(visitDelivery.pendingCount > 0 || visitDelivery.error) && (
        <div className="visit-delivery" role="status">
          <span>
            {visitDelivery.pendingCount > 0
              ? `${visitDelivery.pendingCount} visit${visitDelivery.pendingCount === 1 ? '' : 's'} pending`
              : 'Visit delivery needs attention'}
            {visitDelivery.error ? ` · ${visitDelivery.error}` : ''}
          </span>
          <button type="button" onClick={() => void visitDelivery.retry()}>
            Retry
          </button>
        </div>
      )}
    </main>
  );
}
