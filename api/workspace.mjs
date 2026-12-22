import { workspace } from "../server/workspace.mjs";
export default async function handler(req, res) {
  const request = new Request("https://localhost/api/workspace", {
    method: req.method,
    headers: req.headers,
    body: ["GET", "HEAD"].includes(req.method)
      ? undefined
      : typeof req.body === "string"
        ? req.body
        : JSON.stringify(req.body),
  });
  const response = await workspace(request);
  for (const [name, value] of response.headers) res.setHeader(name, value);
  res.statusCode = response.status;
  res.end(await response.text());
}
