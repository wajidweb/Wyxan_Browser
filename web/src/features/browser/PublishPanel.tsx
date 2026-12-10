'use client';

import { useState, type FormEvent } from 'react';
import {
  canonicalAddress,
  isSiteResponse,
  type Person,
  type SiteResponse,
} from './browser-api';

type PublishPanelProps = {
  people: Person[];
  defaultAuthorId: string;
  onClose: () => void;
  onOpenAddress: (address: string) => void;
};

type PublishResult = {
  site: SiteResponse;
  recovered: boolean;
};

function responseMessage(value: unknown, status: number): string {
  if (typeof value === 'object' && value !== null) {
    if ('code' in value && value.code === 'ADDRESS_TAKEN') {
      return 'That address is already published. Choose a different address.';
    }
    if ('message' in value) {
      if (typeof value.message === 'string') return value.message;
      if (
        Array.isArray(value.message) &&
        value.message.every((message) => typeof message === 'string')
      ) {
        return value.message.join(' ');
      }
    }
  }
  return `The server rejected the publication (${status}).`;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error(`The server returned an invalid response (${response.status}).`);
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'The publication could not be completed.';
}

async function inspectAddress(address: string): Promise<SiteResponse | null> {
  const response = await fetch(`/api/sites/${encodeURIComponent(address)}`, {
    cache: 'no-store',
  });
  const value = await readJson(response);
  if (
    response.status === 404 &&
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    value.code === 'SITE_NOT_FOUND'
  ) {
    return null;
  }
  if (!response.ok) throw new Error(responseMessage(value, response.status));
  if (!isSiteResponse(value) || value.address !== address) {
    throw new Error('The address check returned an invalid site response.');
  }
  return value;
}

export default function PublishPanel({
  people,
  defaultAuthorId,
  onClose,
  onOpenAddress,
}: PublishPanelProps) {
  const [addressDraft, setAddressDraft] = useState('');
  const [authorId, setAuthorId] = useState(defaultAuthorId);
  const [html, setHtml] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PublishResult | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = canonicalAddress(addressDraft);
    if (!address) {
      setError('Enter a valid fictional address, such as new-page.zz.');
      setResult(null);
      return;
    }

    setSaving(true);
    setError('');
    setResult(null);
    let outcomeUncertain = false;
    let failure = '';

    try {
      let response: Response;
      try {
        response = await fetch('/api/sites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address, authorId, html }),
        });
      } catch (requestError) {
        outcomeUncertain = true;
        throw requestError;
      }

      const value = await readJson(response).catch((responseError: unknown) => {
        if (response.ok) outcomeUncertain = true;
        throw responseError;
      });
      if (!response.ok) throw new Error(responseMessage(value, response.status));
      if (!isSiteResponse(value) || value.address !== address) {
        outcomeUncertain = true;
        throw new Error('The publication response did not confirm the saved site.');
      }
      setResult({ site: value, recovered: false });
    } catch (publishError) {
      failure = errorText(publishError);
      if (!outcomeUncertain) {
        setError(failure);
        return;
      }

      try {
        const existingSite = await inspectAddress(address);
        if (existingSite) {
          setResult({ site: existingSite, recovered: true });
          setError('');
        } else {
          setError(`${failure} No page is present at this address; you can safely retry.`);
        }
      } catch (checkError) {
        setError(
          `${failure} The address could not be checked: ${errorText(checkError)}`,
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="publish-panel" aria-labelledby="publish-heading">
      <div className="history-heading">
        <div>
          <p className="eyebrow">Create a page</p>
          <h2 id="publish-heading">Publish</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close publish panel">
          Close
        </button>
      </div>

      <form className="publish-form" onSubmit={(event) => void submit(event)}>
        <label>
          Address
          <input
            required
            value={addressDraft}
            onChange={(event) => {
              setAddressDraft(event.target.value);
              setResult(null);
              setError('');
            }}
            placeholder="new-page.zz"
            disabled={saving}
          />
        </label>
        <label>
          Author
          <select
            required
            value={authorId}
            onChange={(event) => {
              setAuthorId(event.target.value);
              setResult(null);
              setError('');
            }}
            disabled={saving || people.length === 0}
          >
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.displayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          HTML
          <textarea
            required
            value={html}
            onChange={(event) => {
              setHtml(event.target.value);
              setResult(null);
              setError('');
            }}
            placeholder={'<h1>A new page</h1>\n<p>Write something for the small web.</p>'}
            rows={12}
            spellCheck={false}
            disabled={saving}
          />
        </label>
        {error && <p className="publish-error" role="alert">{error}</p>}
        {result && (
          <div className="publish-result" role="status">
            <p>
              {result.recovered
                ? `A site exists at ${result.site.address}. Verify it before opening.`
                : `Published "${result.site.title}" at ${result.site.address}.`}
            </p>
            <button
              type="button"
              onClick={() => onOpenAddress(result.site.address)}
            >
              Open {result.site.address}
            </button>
          </div>
        )}
        <button
          className="publish-submit"
          type="submit"
          disabled={saving || people.length === 0}
        >
          {saving ? 'Publishing...' : 'Publish page'}
        </button>
      </form>
    </aside>
  );
}
