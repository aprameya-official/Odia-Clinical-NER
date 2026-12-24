import test from "node:test";
import assert from "node:assert/strict";
import {workspace} from "../server/workspace.mjs";

function post(body, origin = "https://example.org") {
  return workspace(new Request("https://example.org/api/workspace", {
    method:"POST", headers:{"Content-Type":"application/json","X-Visitor":"1",origin},
    body, duplex:"half"
  }));
}

test("rejects foreign origins even when fetch metadata is absent", async () => {
  assert.equal((await post('{"action":"load"}', "https://another.example")).status, 403);
});

test("bounds streamed bytes before parsing and preserves valid guest loads", async () => {
  const stream = new ReadableStream({start(c){
    c.enqueue(new Uint8Array(400000)); c.enqueue(new Uint8Array(350001)); c.close();
  }});
  assert.equal((await post(stream)).status,413);
  assert.equal((await post("{")).status,400);
  assert.equal((await post('{"action":"load"}')).status,200);
});
