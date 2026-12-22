import { test } from "node:test";
import assert from "node:assert/strict";
import { workspace } from "../server/workspace.mjs";
const data = [
  { name: "Visit", text: "ମୀରା ଆଜି", spans: [{ from: 0, to: 0, type: "PER" }] },
];
const invalid = [{ ...data[0], spans: [...data[0].spans, ...data[0].spans] }];

const files = new Map();
const store = {
  get: async (path) => files.get(path),
  put: async (path, bytes, options) => {
    const prior = files.get(path);
    assert.equal(options.access, "private");
    assert.equal(options.ttlDays, 30);
    if (prior?.blob.etag !== options.ifMatch) throw Error("precondition");
    const blob = { etag: crypto.randomUUID() };
    files.set(path, { stream: bytes, blob });
    return blob;
  },
  del: async (path, options) => {
    if (files.get(path)?.blob.etag !== options.ifMatch)
      throw Error("precondition");
    files.delete(path);
  },
};
function request(input, cookie = "", site = "same-origin") {
  return workspace(
    new Request("https://example.org/api/workspace", {
      method: "POST",
      headers: {
        cookie,
        "Content-Type": "application/json",
        "X-Visitor": "1",
        "sec-fetch-site": site,
      },
      body: JSON.stringify(input),
    }),
    store,
  );
}
const load = { action: "load" },
  save = { action: "save", data, revision: null };
async function visit() {
  const response = await request(load);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
  return cookie.split(";")[0];
}
test("a visitor can persist SQLite records, reopen them and clear their own workspace", async () => {
  const first = await visit(),
    second = await visit();
  assert.notEqual(first, second);
  const result = await request(save, first);
  assert.equal(result.status, 200);
  const { revision } = await result.json();
  assert.ok(revision);
  assert.deepEqual((await (await request(load, first)).json()).data, data);
  assert.equal((await (await request(load, second)).json()).data, null);
  assert.equal((await request(save, first)).status, 409);
  const updated = await request({ ...save, revision }, first);
  assert.equal(updated.status, 200);
  const clear = { action: "clear", revision: (await updated.json()).revision };
  assert.equal((await request(clear, first)).status, 200);
  assert.equal((await (await request(load, first)).json()).data, null);
});
test("rejects invalid data, third-party requests, and writes without a visitor cookie", async () => {
  const cookie = await visit();
  assert.equal((await request({ ...save, data: invalid }, cookie)).status, 422);
  assert.equal((await request(save, cookie, "cross-site")).status, 403);
  assert.equal((await request(save)).status, 409);
});
