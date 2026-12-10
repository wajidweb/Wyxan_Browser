'use client';

import { FormEvent, useEffect, useReducer, useRef, useState } from 'react';
import {
  createNavigationState,
  navigationReducer,
  type TrailEntry,
  type ViewSnapshot,
} from './navigation';
import './browser.css';

const PEOPLE = [
  { id: 'mira', name: 'Mira' },
  { id: 'jules', name: 'Jules' },
  { id: 'ren', name: 'Ren' },
];

const SITES: Record<string, { title: string; body: string }> = {
  'harbor.zz': {
    title: 'Morning at the Harbor',
    body: 'The harbor wakes under a thin band of light. Gulls turn above the pilings while tidepool keepers check the blue ropes. From here, follow Tidepool, or turn inland toward the Market.',
  },
  'tidepool.zz': {
    title: 'The Low Water Notebook',
    body: 'At low tide, small worlds appear between the stones. A forest of kelp bends below the breakwater, and lantern-light gathers along the pier. Follow Kelp or Lantern.',
  },
  'kelp.zz': {
    title: 'A Forest Below',
    body: 'Below the surface, kelp streams north and south with the current. Tiny fish shelter among the blades. Continue to Weather or Reef.',
  },
  'weather.zz': {
    title: 'Reading the Wind',
    body: 'The west wind carries the smell of rain. Cloud bands flatten above the channel, and the barometer falls. The archive holds old observations.',
  },
  'lantern.zz': {
    title: 'Lights on the Pier',
    body: 'Lanterns mark the pier after sunset. Their reflections make a narrow second road across the dark water.',
  },
};

function canonicalAddress(raw: string): string | null {
  const address = raw.trim().toLowerCase();
  if (address.length > 253 || /^[a-z][a-z0-9+.-]*:/i.test(address)) return null;
  const labels = address.split('.');
  if (labels.length < 2) return null;
  if (!labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    return null;
  }
  return address;
}

function makeEntryId(address: string, ordinal: number): string {
  return `${address}-${ordinal}-${Date.now().toString(36)}`;
}

export default function BrowserWorkspace() {
  const [navigation, dispatch] = useReducer(
    navigationReducer,
    'mira',
    createNavigationState,
  );
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const tokenRef = useRef(0);
  const entryOrdinalRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIntentRef = useRef<{ token: number; personId: string } | null>(null);

  const person = navigation.selectedPersonId;
  const trail = navigation.trails[person] ?? { entries: [], cursor: 0, pending: null };
  const activeEntry: TrailEntry | undefined = trail.entries[trail.cursor];

  useEffect(() => {
    if (!contentRef.current || !activeEntry) return;
    contentRef.current.scrollTo({
      left: activeEntry.scroll.x,
      top: activeEntry.scroll.y,
    });
  }, [activeEntry?.id]);

  function clearTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function saveOutgoingScroll() {
    if (!contentRef.current) return { x: 0, y: 0 };
    return { x: contentRef.current.scrollLeft, y: contentRef.current.scrollTop };
  }

  function startNavigation(snapshotPromise: () => Promise<ViewSnapshot>) {
    clearTimer();
    const token = ++tokenRef.current;
    activeIntentRef.current = { token, personId: person };
    const outgoingScroll = saveOutgoingScroll();
    dispatch({ type: 'start-navigation', personId: person, token });
    setIsLoading(true);
    setStatus('Loading...');

    snapshotPromise().then((snapshot) => {
      if (
        activeIntentRef.current?.token !== token ||
        activeIntentRef.current.personId !== person
      ) {
        return;
      }
      dispatch({
        type: 'commit-navigation',
        personId: person,
        token,
        entryId: makeEntryId(
          snapshot.kind === 'site'
            ? snapshot.address
            : snapshot.kind === 'missing'
              ? snapshot.address
              : 'search',
          ++entryOrdinalRef.current,
        ),
        snapshot,
        outgoingScroll,
      });
      activeIntentRef.current = null;
      setIsLoading(false);
      setStatus('');
    });
  }

  function resolveAddress(address: string): Promise<ViewSnapshot> {
    return new Promise((resolve) => {
      timerRef.current = setTimeout(() => {
        const site = SITES[address];
        resolve(site
          ? { kind: 'site', address, title: site.title, body: site.body }
          : { kind: 'missing', address });
      }, 350);
    });
  }

  function submitAddress(event: FormEvent) {
    event.preventDefault();
    const address = canonicalAddress(draft);
    if (!address) {
      setStatus('Invalid address');
      return;
    }
    setDraft(address);
    startNavigation(() => resolveAddress(address));
  }

  function traverse(direction: 'back' | 'forward') {
    clearTimer();
    activeIntentRef.current = null;
    if (navigation.trails[person]?.pending) {
      dispatch({
        type: 'cancel-navigation',
        personId: person,
        token: navigation.trails[person].pending.token,
      });
    }
    dispatch({
      type: 'traverse',
      personId: person,
      direction,
      outgoingScroll: saveOutgoingScroll(),
    });
    setIsLoading(false);
    setStatus('');
  }

  function switchPerson(nextPersonId: string) {
    clearTimer();
    activeIntentRef.current = null;
    setDraft('');
    setStatus('');
    setIsLoading(false);
    dispatch({ type: 'switch-person', personId: nextPersonId });
  }

  const backDisabled = trail.cursor <= 0;
  const forwardDisabled = trail.cursor >= trail.entries.length - 1;

  return (
    <main className="browser-shell">
      <header className="browser-chrome">
        <div className="brand">SMALL WEB</div>
        <label className="identity">
          Browsing as
          <select value={person} onChange={(event) => switchPerson(event.target.value)}>
            {PEOPLE.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        </label>
      </header>

      <nav className="navigation-bar" aria-label="Browser controls">
        <button type="button" onClick={() => traverse('back')} disabled={backDisabled || isLoading}>
          Back
        </button>
        <button type="button" onClick={() => traverse('forward')} disabled={forwardDisabled || isLoading}>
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
      </nav>

      {status && <div className="status" role="status">{status}</div>}

      <div
        className="viewer"
        ref={contentRef}
        onScroll={() => {
          if (!activeEntry || isLoading) return;
          dispatch({
            type: 'save-scroll',
            personId: person,
            entryId: activeEntry.id,
            scroll: saveOutgoingScroll(),
          });
        }}
      >
        {!activeEntry || activeEntry.snapshot.kind === 'home' ? (
          <section className="page home-page">
            <p className="eyebrow">Welcome to the fictional web</p>
            <h1>Choose a place to begin</h1>
            <p>Try Harbor, Tidepool, Kelp, Weather, or Lantern.</p>
            <div className="quick-links">
              {['harbor.zz', 'tidepool.zz', 'kelp.zz', 'weather.zz'].map((address) => (
                <button
                  key={address}
                  type="button"
                  onClick={() => {
                    setDraft(address);
                    startNavigation(() => resolveAddress(address));
                  }}
                >
                  {address}
                </button>
              ))}
            </div>
          </section>
        ) : activeEntry.snapshot.kind === 'site' ? (
          <article className="page site-page">
            <p className="eyebrow">{activeEntry.snapshot.address}</p>
            <h1>{activeEntry.snapshot.title}</h1>
            <p>{activeEntry.snapshot.body}</p>
            <div className="trail-links">
              {['tidepool.zz', 'kelp.zz', 'lantern.zz', 'harbor.zz'].map((address) => (
                <button
                  key={address}
                  type="button"
                  onClick={() => {
                    setDraft(address);
                    startNavigation(() => resolveAddress(address));
                  }}
                >
                  {address}
                </button>
              ))}
            </div>
          </article>
        ) : activeEntry.snapshot.kind === 'missing' ? (
          <section className="page missing-page">
            <p className="eyebrow">Nowhere</p>
            <h1>{activeEntry.snapshot.address}</h1>
            <p>No page has been published at this address.</p>
          </section>
        ) : (
          <section className="page search-page">
            <p className="eyebrow">Search</p>
            <h1>{activeEntry.snapshot.query}</h1>
            {activeEntry.snapshot.results.length === 0 ? (
              <p>No results.</p>
            ) : (
              <p>{activeEntry.snapshot.results.join(', ')}</p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
