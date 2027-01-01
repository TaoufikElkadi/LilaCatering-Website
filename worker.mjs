// The Worker that goes live: OpenNext's own, plus partial video responses.
// Workers static assets ignore Range requests, and Safari (iPhone) only plays
// a video from a server that answers them with 206.
import site from './.open-next/worker.js';
import sizes from './lib/video-sizes.json';
export * from './.open-next/worker.js';

const VIDEO_CACHE = 'public,max-age=86400,stale-while-revalidate=604800';

/** Passes on bytes start..end only, without holding the whole film in memory. */
function slice(body, start, end) {
  const reader = body.getReader();
  let at = 0;
  return new ReadableStream({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        const from = Math.max(0, start - at);
        const to = Math.min(value.length, end + 1 - at);
        at += value.length;
        if (to <= from) continue;
        controller.enqueue(value.subarray(from, to));
        if (at > end) {
          controller.close();
          await reader.cancel();
        }
        return;
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

async function video(request, env, size) {
  const headers = new Headers(request.headers);
  headers.delete('range');
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  const file = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers }));
  if (file.status !== 200) return file;

  const out = new Headers(file.headers);
  out.set('Accept-Ranges', 'bytes');
  out.set('Cache-Control', VIDEO_CACHE);
  if (!range || (!range[1] && !range[2]) || request.method !== 'GET') {
    return new Response(file.body, { status: 200, headers: out });
  }

  // "bytes=a-b", "bytes=a-" or "bytes=-n" (the last n bytes).
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    await file.body?.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const length = end - start + 1;
  out.set('Content-Range', `bytes ${start}-${end}/${size}`);
  out.set('Content-Length', String(length));
  const body = length === size ? file.body : slice(file.body, start, end);
  return new Response(body.pipeThrough(new FixedLengthStream(length)), { status: 206, headers: out });
}

export default {
  fetch(request, env, ctx) {
    const size = sizes[new URL(request.url).pathname];
    return size ? video(request, env, size) : site.fetch(request, env, ctx);
  },
};
