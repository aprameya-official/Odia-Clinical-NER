import { build } from "esbuild";
import fs from "node:fs";
const dir = "dist";
fs.cpSync("static", dir, { recursive: true });
const families = ["plus-jakarta-sans", "fraunces", "noto-sans-oriya"];
let licenses = "";
for (const pkg of [
  "preact",
  "lucide-preact",
  ...families.map((f) => "@fontsource-variable/" + f),
])
  licenses +=
    pkg +
    "\n" +
    fs.readFileSync("node_modules/" + pkg + "/LICENSE", "utf8") +
    "\n\n";
fs.writeFileSync(dir + "/licenses.txt", licenses);
for (const f of families)
  fs.copyFileSync(
    "node_modules/@fontsource-variable/" +
      f +
      "/files/" +
      f +
      "-" +
      (f.startsWith("noto") ? "oriya" : "latin") +
      "-wght-normal.woff2",
    dir + "/" + f + ".woff2",
  );
const client = await build({
  write: false,
  entryPoints: ["src/app.jsx"],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  jsxImportSource: "preact",
  outfile: dir + "/app.js",
  minify: true,
  target: "es2020",
  external: ["*.woff2"],
  plugins: [{ name: "root-fonts", setup(ctx) {
    ctx.onResolve({ filter: /\.woff2$/ }, ({path}) => ({path: "/" + path.split("/").pop(), external:true}));
  }}],
}).catch(() => process.exit(1));

// Keep the HTML revalidating and version every immutable asset by its bytes.
let html = fs.readFileSync("static/index.html", "utf8");
fs.mkdirSync(dir + "/assets", {recursive:true});
for (const file of client.outputFiles) {
  const ext = file.path.endsWith(".css") ? "css" : "js";
  const name = "assets/app-" + file.hash.replaceAll("/", "_").replaceAll("+", "-") + "." + ext;
  fs.writeFileSync(dir + "/" + name, file.contents);
  html = html.replace("app." + ext, name);
}
fs.writeFileSync(dir + "/index.html", html);

// Vercel serves api/ directly. Standalone uploads need a bundled handler.
if (process.env.VERCEL !== "1") {
  fs.copyFileSync("vercel.json", "dist/vercel.json");
  await build({entryPoints:['api/workspace.mjs'],bundle:true,format:'esm',platform:'node',target:'node22',external:['@vercel/blob'],outfile:'dist/api/workspace.mjs'})
  fs.writeFileSync('dist/package.json',JSON.stringify({private:true,type:'module',dependencies:{'@vercel/blob':JSON.parse(fs.readFileSync('package.json')).dependencies['@vercel/blob']}}))
}
