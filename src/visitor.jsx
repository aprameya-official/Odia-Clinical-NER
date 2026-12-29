import { useState, useEffect, useRef, useCallback } from "preact/hooks";
async function request(body) {
  const response = await fetch("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Visitor": "1" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(data?.error || "Unable to reach storage. Please retry.");
  return data;
}
// Serialize the first cookie-setting request across tabs where Web Locks is available.
function load() {
  return navigator.locks
    ? navigator.locks.request("visitor-workspace", () =>
        request({ action: "load" }),
      )
    : request({ action: "load" });
}
export function useVisitor() {
  const [snapshot, setSnapshot] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const active = useRef(false),
    channel = useRef(null),
    generation = useRef(0),
    deferred = useRef(false);
  const refresh = useCallback(async (background=false) => {
    if (active.current) return;
    deferred.current=false;
    const requestId = ++generation.current;
    try {
      const next = await load();
      if (requestId === generation.current) {
        if(background===true && document.querySelector("dialog[open]")){deferred.current=true;return;}
        setSnapshot(next);
        setError("");
      }
    } catch (e) {
      if (requestId === generation.current) setError(e.message);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const receive = () => {
      if(document.hidden||!navigator.onLine||document.querySelector("dialog[open]")) deferred.current=true;
      else void refresh(true);
    };
    if (window.BroadcastChannel) {
      channel.current = new BroadcastChannel("visitor-db");
      channel.current.onmessage = receive;
    }
    window.addEventListener("focus", receive);
    window.addEventListener("online", receive);
    document.addEventListener("visibilitychange", receive);
    return () => {
      generation.current++;
      channel.current?.close();
      window.removeEventListener("focus", receive);
      window.removeEventListener("online", receive);
      document.removeEventListener("visibilitychange", receive);
    };
  }, [refresh]);
  useEffect(()=>{
    if(deferred.current&&!active.current&&!document.hidden&&navigator.onLine&&!document.querySelector("dialog[open]"))void refresh(true);
  });
  async function write(data) {
    if (active.current) throw Error("Save in progress. Please wait.");
    if (!snapshot)
      throw Error("Storage is still connecting. Retry in a moment.");
    active.current = true;
    setBusy(true);
    generation.current++;
    try {
      const next = await request({
        action: data === null ? "clear" : "save",
        data,
        revision: snapshot.revision,
      });
      setSnapshot(next);
      setError("");
      channel.current?.postMessage("refresh");
    } catch (e) {
      setError(e.message);
      throw e;
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  return {
    data: snapshot?.data,
    ready: !!snapshot,
    write,
    refresh,
    error,
    busy,
  };
}
