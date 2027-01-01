// The Worker that goes live: OpenNext's own, plus partial video responses.
// Workers static assets ignore Range requests, and Safari (iPhone) only plays
// a video from a server that answers them with 206.
import site from './.open-next/worker.js';
export * from './.open-next/worker.js';

const VIDEO_CACHE = 'public,max-age=86400,stale-while-revalidate=604800';

async function video(request, env) {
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

  const data = await file.arrayBuffer();
  const size = data.byteLength;
  // "bytes=a-b", "bytes=a-" or "bytes=-n" (the last n bytes).
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  out.set('Content-Range', `bytes ${start}-${end}/${size}`);
  out.set('Content-Length', String(end - start + 1));
  // A view, not a copy; a new Response also sets the right length.
  return new Response(new Uint8Array(data, start, end - start + 1), { status: 206, headers: out });
}

export default {
  fetch(request, env, ctx) {
    if (/^\/hero-reel-[^/]*\.mp4$/.test(new URL(request.url).pathname)) return video(request, env);
    return site.fetch(request, env, ctx);
  },
};
