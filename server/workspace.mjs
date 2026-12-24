import {readWorkspace, sameOrigin} from "./request.mjs";
import { randomBytes, createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { get, put, del, BlobPreconditionFailedError } from "@vercel/blob";
import { validate, storeRows, loadRows } from "./domain.mjs";

// SQLite files never come from a client. Each write creates a fresh database
// and commits the whole snapshot to private storage with an ETag precondition.
export function database(bytes, data) {
  const folder = mkdtempSync(join(tmpdir(), "visitor-"));
  const file = join(folder, "data.sqlite");
  try {
    if (bytes) writeFileSync(file, bytes, { mode: 0o600 });
    const db = new DatabaseSync(file, { readOnly: !!bytes });
    try {
      if (bytes) return loadRows(db);
      db.exec("PRAGMA foreign_keys=ON; BEGIN");
      storeRows(db, data);
      db.exec("COMMIT");
    } finally {
      db.close();
    }
    return readFileSync(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
const cookie = "__Host-visitor";
const max = 750000;
export async function workspace(req, storage = { get, put, del }) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
  });
  const send = (value, status = 200) =>
    Response.json(value, { status, headers });
  const problem = (error, status) => send({ error }, status);
  const conflict = () =>
    problem("Your workspace has changed. Refresh and retry.", 409);
  if (
    req.method !== "POST" ||
    !sameOrigin(req) ||
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("x-visitor") !== "1" ||
    (req.headers.get("sec-fetch-site") || "same-origin") !== "same-origin"
  )
    return problem("Use the app to manage your workspace.", 403);
  if (Number(req.headers.get("content-length")) > max)
    return problem("Workspace limit is 750 KB.", 413);
  let input;
  try {
    input = await readWorkspace(req);
  } catch (error) {
    if (error instanceof RangeError) return problem("Workspace limit is 750 KB.",413);
    return problem("Invalid JSON.",400);
  }
  const action = input?.action;
  if (!["load", "save", "clear"].includes(action))
    return problem("Unknown operation.", 400);
  const id = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-visitor=([a-f0-9]{64})(?:;|$)/)?.[1];
  function remember(value) {
    headers.set(
      "Set-Cookie",
      cookie +
        "=" +
        value +
        "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000",
    );
  }
  const empty = () => send({ data: null, revision: null });
  if (!id) {
    if (action !== "load")
      return problem("Enable cookies and refresh before saving.", 409);
    remember(randomBytes(32).toString("hex"));
    return empty();
  }
  const path =
    "visitors/" + createHash("sha256").update(id).digest("hex") + ".sqlite";
  try {
    if (action === "load") {
      const saved = await storage.get(path, {
        access: "private",
        useCache: false,
      });
      if (!saved) return empty();
      const data = database(
        Buffer.from(await new Response(saved.stream).arrayBuffer()),
      );
      return send({ data, revision: saved.blob.etag });
    }
    const version = input.revision;
    if (
      version !== null &&
      (typeof version !== "string" ||
        !version.length ||
        version.length > 128 ||
        version.includes("*") ||
        version.includes(","))
    )
      return conflict();
    if (action === "clear") {
      if (!version) return conflict();
      await storage.del(path, { ifMatch: version });
      return empty();
    }
    if (Buffer.byteLength(JSON.stringify(input)) > max)
      return problem("Workspace limit is 750 KB.", 413);
    let clean;
    try {
      clean = validate(input.data);
    } catch {
      return problem("Invalid records. Check the fields and try again.", 422);
    }
    const bytes = database(null, clean);
    const result = await storage.put(path, bytes, {
      access: "private",
      contentType: "application/vnd.sqlite3",
      addRandomSuffix: false,
      ttlDays: 30,
      ...(version
        ? { ifMatch: version, allowOverwrite: true }
        : { allowOverwrite: false }),
    });
    remember(id);
    return send({ revision: result.etag, data: clean });
  } catch (e) {
    if (
      e instanceof BlobPreconditionFailedError ||
      /already exists|precondition/i.test(e.message)
    )
      return conflict();
    console.error("Workspace operation failed", action, e.name, e.code);
    return problem("Storage is temporarily unavailable. Please retry.", 503);
  }
}
