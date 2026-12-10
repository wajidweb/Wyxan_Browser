'use client';

import { useEffect, useRef, useState } from 'react';
import { isVisitPage, type VisitRow } from './visits';

type HistoryDrawerProps = {
  personId: string;
  personName: string;
  refreshToken: number;
  onClose: () => void;
  onOpenAddress: (address: string) => void;
};

function formatTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export default function HistoryDrawer({
  personId,
  personName,
  refreshToken,
  onClose,
  onOpenAddress,
}: HistoryDrawerProps) {
  const [rows, setRows] = useState<VisitRow[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);

  useEffect(() => {
    const requestGeneration = generation.current + 1;
    generation.current = requestGeneration;
    const controller = new AbortController();
    setRows([]);
    setCursor(undefined);
    setLoading(true);
    setLoadingMore(false);
    setError('');

    void fetch(`/api/people/${encodeURIComponent(personId)}/visits`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const value: unknown = await response.json();
        if (!response.ok) throw new Error(`History request failed (${response.status}).`);
        if (
          !isVisitPage(value) ||
          value.rows.some((row) => row.personId !== personId)
        ) {
          throw new Error('The history response has an invalid shape or person.');
        }
        if (generation.current !== requestGeneration) return;
        setRows(value.rows);
        setCursor(value.nextCursor);
      })
      .catch((failure: unknown) => {
        if (failure instanceof Error && failure.name === 'AbortError') return;
        if (generation.current === requestGeneration) {
          setError(failure instanceof Error ? failure.message : 'Could not load visit history.');
        }
      })
      .finally(() => {
        if (generation.current === requestGeneration) setLoading(false);
      });

    return () => {
      controller.abort();
      if (generation.current === requestGeneration) generation.current += 1;
    };
  }, [personId, refreshToken]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    const requestGeneration = generation.current;
    const controller = new AbortController();
    setLoadingMore(true);
    setError('');
    try {
      const url = new URLSearchParams({ cursor });
      const response = await fetch(
        `/api/people/${encodeURIComponent(personId)}/visits?${url.toString()}`,
        { cache: 'no-store', signal: controller.signal },
      );
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(`History request failed (${response.status}).`);
      if (
        !isVisitPage(value) ||
        value.rows.some((row) => row.personId !== personId)
      ) {
        throw new Error('The history response has an invalid shape or person.');
      }
      if (generation.current !== requestGeneration) return;
      setRows((current) => {
        const knownIds = new Set(current.map((row) => row.visitId));
        return [...current, ...value.rows.filter((row) => !knownIds.has(row.visitId))];
      });
      setCursor(value.nextCursor);
    } catch (failure) {
      if (
        generation.current === requestGeneration &&
        !(failure instanceof Error && failure.name === 'AbortError')
      ) {
        setError(failure instanceof Error ? failure.message : 'Could not load older visits.');
      }
    } finally {
      if (generation.current === requestGeneration) setLoadingMore(false);
    }
  }

  return (
    <aside className="history-drawer" aria-label={`${personName} visit history`}>
      <header className="history-heading">
        <div>
          <p className="eyebrow">In history</p>
          <h2>{personName}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close history">
          Close
        </button>
      </header>
      {error && <p className="history-error" role="alert">{error}</p>}
      {loading ? (
        <p className="history-message" role="status">Loading history...</p>
      ) : rows.length === 0 ? (
        <p className="history-message">No recorded visits yet.</p>
      ) : (
        <ol className="history-list">
          {rows.map((row) => (
            <li key={row.visitId}>
              <button
                type="button"
                className="history-row"
                onClick={() => onOpenAddress(row.address)}
              >
                <span className="history-row-address">{row.address}</span>
                <span className="history-row-title">
                  {row.title ?? (row.outcome === 'missing' ? 'Nowhere' : 'Untitled page')}
                </span>
                <span className="history-row-detail">
                  {formatTime(row.arrivedAt)} · {row.method} · {row.outcome}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {cursor && (
        <button
          type="button"
          className="history-more"
          onClick={() => void loadMore()}
          disabled={loadingMore}
        >
          {loadingMore ? 'Loading...' : 'Load older visits'}
        </button>
      )}
    </aside>
  );
}
