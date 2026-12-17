'use client';

import { useEffect, useState } from 'react';

export function useCatalog(enabled = true) {
  const [catalog, setCatalog] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    const signal = new AbortController();
    let timer;
    function apply(next) {
      if (signal.signal.aborted) return;
      setCatalog(previous => previous?.contentRevision >= next.contentRevision ? previous : next);
    }
    async function refresh() {
      try {
        const response = await fetch('/api/catalog', { cache: 'no-store', signal: signal.signal });
        if (response.ok) apply(await response.json());
      } catch {}
    }
    refresh();
    const stream = new EventSource('/api/catalog/stream');
    stream.onmessage = event => apply(JSON.parse(event.data));
    stream.onerror = () => { timer ??= setInterval(refresh, 3000); };
    stream.onopen = () => {
      clearInterval(timer);
      timer = undefined;
    };
    return () => {
      signal.abort();
      stream.close();
      clearInterval(timer);
    };
  }, [enabled]);
  return catalog;
}

export async function saveSharedCatalog(config, revision) {
  const response = await fetch('/api/catalog', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config, revision }),
  });
  const result = await response.json();
  return response.ok ? { revision: result.contentRevision } : result;
}
