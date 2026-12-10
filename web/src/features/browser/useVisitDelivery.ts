'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isVisitReceipt,
  PENDING_VISIT_PREFIX,
  type VisitReceipt,
} from './visits';

type VisitDeliveryState = {
  pendingCount: number;
  error: string;
  enqueue: (receipt: VisitReceipt) => void;
  retry: () => Promise<void>;
};

function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message : 'Visit delivery failed.';
}

export function useVisitDelivery(onAcknowledged: () => void): VisitDeliveryState {
  const pending = useRef(new Map<string, VisitReceipt>());
  const inFlight = useRef(new Set<string>());
  const persisted = useRef(new Set<string>());
  const onAcknowledgedRef = useRef(onAcknowledged);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState('');
  onAcknowledgedRef.current = onAcknowledged;

  const retry = useCallback(async () => {
    for (const receipt of pending.current.values()) {
      if (inFlight.current.has(receipt.visitId)) continue;
      inFlight.current.add(receipt.visitId);

      try {
        const response = await fetch(
          `/api/people/${encodeURIComponent(receipt.personId)}/visits/${encodeURIComponent(receipt.visitId)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              address: receipt.address,
              arrivedAt: receipt.arrivedAt,
              method: receipt.method,
              outcome: receipt.outcome,
              ...(receipt.title ? { title: receipt.title } : {}),
            }),
          },
        );
        const result: unknown = await response.json();
        if (
          !response.ok ||
          typeof result !== 'object' ||
          result === null ||
          !('visitId' in result) ||
          result.visitId !== receipt.visitId ||
          !('inserted' in result) ||
          typeof result.inserted !== 'boolean'
        ) {
          const message =
            typeof result === 'object' &&
            result !== null &&
            'message' in result &&
            typeof result.message === 'string'
              ? result.message
              : `Visit request failed (${response.status}).`;
          throw new Error(message);
        }

        if (persisted.current.has(receipt.visitId)) {
          try {
            localStorage.removeItem(`${PENDING_VISIT_PREFIX}${receipt.visitId}`);
          } catch {
            throw new Error('Visit was acknowledged, but its saved receipt could not be cleared.');
          }
        }
        pending.current.delete(receipt.visitId);
        persisted.current.delete(receipt.visitId);
        setPendingCount(pending.current.size);
        setError('');
        onAcknowledgedRef.current();
      } catch (failure) {
        setError(errorMessage(failure));
      } finally {
        inFlight.current.delete(receipt.visitId);
      }
    }
  }, []);

  const enqueue = useCallback(
    (receipt: VisitReceipt) => {
      pending.current.set(receipt.visitId, receipt);
      try {
        localStorage.setItem(
          `${PENDING_VISIT_PREFIX}${receipt.visitId}`,
          JSON.stringify(receipt),
        );
        persisted.current.add(receipt.visitId);
      } catch {
        setError('Visit storage is unavailable; this receipt will retry while this tab stays open.');
      }
      setPendingCount(pending.current.size);
      void retry();
    },
    [retry],
  );

  useEffect(() => {
    try {
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (!key?.startsWith(PENDING_VISIT_PREFIX)) continue;
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const value: unknown = JSON.parse(raw);
          if (
            !isVisitReceipt(value) ||
            key !== `${PENDING_VISIT_PREFIX}${value.visitId}`
          ) {
            setError('A saved visit receipt is invalid and could not be delivered.');
            continue;
          }
          pending.current.set(value.visitId, value);
          persisted.current.add(value.visitId);
        } catch {
          setError('A saved visit receipt is invalid and could not be delivered.');
        }
      }
      setPendingCount(pending.current.size);
    } catch {
      setError('Saved visits could not be read from browser storage.');
    }

    void retry();
    const handleOnline = () => void retry();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [retry]);

  return { pendingCount, error, enqueue, retry };
}
