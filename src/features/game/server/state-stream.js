import { createRealtime, rawSql } from '@neon/realtime/server';

function realtime() {
  const { NEON_REALTIME_SECRET: secret, NEON_REALTIME_URL: url, DATABASE_URL: database } = process.env;
  if (!secret || !url || !database) return null;
  return globalThis.xtasisRealtime ??= createRealtime({
    secret, url, db: decodeURIComponent(new URL(database).pathname.slice(1)), logLevel: 'warn',
  });
}

export function stateStream(request, initial, read, sql, params, version, { liveCheckMs = 20000 } = {}) {
  const encoder = new TextEncoder();
  const feed = realtime();
  let subscription, unlisten, timer, heartbeat, controller, closed, syncing, queued;
  let lastVersion = version(initial);

  function cleanup() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    clearInterval(heartbeat);
    unlisten?.();
    subscription?.unsubscribe();
    request.signal.removeEventListener('abort', cleanup);
    try { controller.close(); } catch {}
  }

  function send(value) {
    controller.enqueue(encoder.encode('data: ' + JSON.stringify(value) + '\n\n'));
  }

  async function refresh() {
    if (closed) return;
    if (syncing) {
      queued = true;
      return;
    }
    syncing = true;
    try {
      const value = await read();
      if (closed) return;
      if (!value) {
        cleanup();
      } else if (version(value) !== lastVersion) {
        lastVersion = version(value);
        send(value);
      }
    } catch {
      // The next live event or poll retries the read.
    } finally {
      syncing = false;
      if (queued) {
        queued = false;
        refresh();
      }
    }
  }

  const stream = new ReadableStream({
    start(output) {
      controller = output;
      if (request.signal.aborted) return cleanup();
      request.signal.addEventListener('abort', cleanup, { once: true });
      send(initial);
      heartbeat = setInterval(() => controller.enqueue(encoder.encode(': ping\n\n')), 15000);
      let live = false;
      let lastCheck = Date.now();
      timer = setInterval(() => {
        if (!live || Date.now() - lastCheck >= liveCheckMs) {
          lastCheck = Date.now();
          refresh();
        }
      }, Math.min(2000, liveCheckMs));
      feed?.subscribe(rawSql(sql, params)).then(result => {
        if (closed) return result.unsubscribe();
        subscription = result;
        unlisten = result.onChange(({ status }) => {
          live = status === 'live';
          if (live) refresh();
        });
      }).catch(() => {});
    },
    cancel: cleanup,
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
