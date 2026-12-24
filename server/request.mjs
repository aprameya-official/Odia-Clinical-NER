// Count the actual bytes before parsing, even for streamed requests.
export async function readWorkspace(req) {
  const limit = 750000;
  const length = req.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit))
    throw new RangeError();
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        throw new RangeError();
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(Buffer.concat(chunks)));
  } finally {
    reader.releaseLock();
  }
}

export function sameOrigin(req) {
  const origin = req.headers.get("origin");
  if (origin === null) return true;
  const host = req.headers.get("host") || new URL(req.url).host;
  return origin === "https://" + host ||
    (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && origin === "http://" + host);
}
