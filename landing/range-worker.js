/* The landing page is static files. Only the promo video runs through this script, because the static file host
   answers every request with the whole file and Safari will not play a video without byte ranges (206). */
/* The video's bytes, kept per path for the life of this isolate: a Range request (every seek, every viewer) slices the
   copy already read instead of fetching and reading all 4.6 MB again. A deploy starts new isolates, so a new video is
   never served from an old copy. A failed read is forgotten so the next request tries again. */
const videoBuf = new Map();
function readOnce(path, getRes, fetchGet) {
  if (videoBuf.has(path)) {
    if (getRes && getRes.body) getRes.body.cancel();
    return videoBuf.get(path);
  }
  /* I-1: never cache HEAD responses or 0-byte buffers; on a cold HEAD+Range, fetch the full GET copy once. */
  const p = (getRes ? Promise.resolve(getRes) : fetchGet().then(r => {
    if (!r || r.status !== 200) throw new Error('range fetch ' + (r ? r.status : 'empty'));
    return r;
  })).then(r => r.arrayBuffer()).then(buf => {
    if (!buf || buf.byteLength === 0) videoBuf.delete(path);
    return buf;
  }).catch(e => { videoBuf.delete(path); throw e; });
  videoBuf.set(path, p);
  return p;
}
export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    const url = new URL(request.url);
    const isVideo = url.pathname.endsWith('.mp4');
    if (!isVideo || res.status !== 200 || (request.method !== 'GET' && request.method !== 'HEAD')) return res;
    const isHead = request.method === 'HEAD';
    const headers = new Headers(res.headers);
    headers.set('Accept-Ranges', 'bytes');
    const range = request.headers.get('Range');
    if (!range) return new Response(isHead ? null : res.body, { status: 200, headers });
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    /* I-2 (RFC 9110 §14.2): ignore unknown units, multi-range, or syntactically invalid Range headers and serve 200 OK. */
    if (!m || (m[1] === '' && m[2] === '')) {
      return new Response(isHead ? null : res.body, { status: 200, headers });
    }
    if (isHead && res.body) res.body.cancel();
    const buf = await readOnce(url.pathname, isHead ? null : res, () => env.ASSETS.fetch(new Request(request.url, { method: 'GET' })));
    const size = buf.byteLength;
    let start = m[1] !== '' ? +m[1] : NaN, end = m[2] !== '' ? +m[2] : size - 1;
    if (m[1] === '' && m[2] !== '') { start = Math.max(0, size - +m[2]); end = size - 1; }   /* bytes=-N: the last N bytes */
    if (isNaN(start) || start >= size || end < start) {
      headers.delete('Content-Length');
      headers.set('Content-Range', 'bytes */' + size);
      return new Response(null, { status: 416, headers });
    }
    end = Math.min(end, size - 1);
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(isHead ? null : buf.slice(start, end + 1), { status: 206, headers });
  }
};
