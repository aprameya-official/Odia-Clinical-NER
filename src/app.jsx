import "./reliability.js";
import { render } from "preact";
import { useState, useRef, useMemo, useEffect } from "preact/hooks";
import {
  Sun, Moon, Tags,
  FileText,
  ChevronDown,
  ChevronRight,
  Download,
  ArrowUpRight,
  Undo2,
  Redo2,
  BookOpen,
  Braces,
  Highlighter,
  ChartNoAxesCombined,
  Database,
  Info,
  Plus,
  Pencil,
  ShieldCheck,
  Check,
  Trash2,
  ArrowRight,
  Layers,
  FileDown,
  ListFilter,
  RotateCcw,
  ScanText,
} from "lucide-preact";
import { Modal, download } from "../shared.jsx";
import {
  kinds,
  samples,
  tokenize,

  change,
  bio,
  readBio,
  readJson,
  writeBio,
  writeCsv,
} from "./entities.mjs";
import { assist } from "./tagger.mjs";
import checks from "./synthetic-check.json";
import weights from "./weights.json";
import {useVisitor} from "./visitor.jsx";
import {evaluate,metricsCSV,reviewerChanges,applyReview} from "./batch.mjs";
const suggest=(tokens)=>assist(tokens,weights);
import results from "./results.json";
import "./style.css";
const views = ["Annotation lab", "Model results", "Dataset"];
const lookup = Object.fromEntries(kinds.map((k) => [k[0], k]));
const theme = (id) => ({ "--color": lookup[id][2], "--tint": lookup[id][3] });
const fixed = (n) => Number(n).toLocaleString("en-US");
function Ribbon() {
  return (
    <svg class="ribbon" viewBox="0 0 550 188" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="d">
          <stop stop-color="#fad98a" />
          <stop offset=".4" stop-color="#ce573a" />
          <stop offset=".76" stop-color="#87234a" />
          <stop offset="1" stop-color="#ce83ae" />
        </linearGradient>
      </defs>
      {Array.from({ length: 34 }, (_, i) => (
        <path
          d={
            "M 0 " +
            (117 - i) +
            " C 120 " +
            (25 + i * 5) +
            " 148 " +
            (255 - i * 4) +
            " 275 " +
            (99 - i * 1.75) +
            " S 431 " +
            (198 - i * 5) +
            " 550 " +
            (59 + i * 2.2)
          }
          stroke="url(#d)"
          opacity=".57"
          stroke-width=".9"
        />
      ))}
      {[
        ["ଅ", 100, 83],
        ["ଓ", 284, 64],
        ["ଆ", 435, 110],
      ].map(([t, x, y], i) => (
        <g transform={"translate(" + x + " " + y + ")"}>
          <circle
            r={i === 1 ? 35 : 24}
            fill="#fbf9f5"
            stroke={i === 1 ? "#9b3d63" : "#dc967c"}
          />
          <text
            y={i === 1 ? 13 : 9}
            text-anchor="middle"
            font-size={i === 1 ? 35 : 25}
            fill="#852f52"
            font-family="Odia"
          >
            {t}
          </text>
        </g>
      ))}
    </svg>
  );
}
function make(i) {
  const text = samples[i][1];
  return { text, spans: suggest(tokenize(text)), name: samples[i][0] };
}
function Appearance(){
  const [pref,set]=useState(()=>{try{return localStorage.getItem("odia.palette")||"system"}catch{return "system"}});
  const [dark,change]=useState(()=>matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(()=>{
    const media=matchMedia("(prefers-color-scheme: dark)");
    function update(){
      const on=pref==="system"?media.matches:pref==="dark";
      document.documentElement.classList.toggle("plum",on);
      change(on);
    }
    update();
    media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[pref]);
  return <div class="appearance">
    {dark?<Moon/>:<Sun/>}
    <select aria-label="Color theme" value={pref} onChange={e=>{
      const value=e.currentTarget.value;
      set(value);
      try{localStorage.setItem("odia.palette",value)}catch{}
    }}>
      <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
    </select>
  </div>;
}

function App() {
  const [odia,language]=useState(()=>{try{return localStorage.getItem("odia.controls")==="or"}catch{return false}});
  const tr=(en,or)=>odia?or:en;
  const titles=odia?["ଟୀକାକରଣ କକ୍ଷ","ମଡେଲ୍ ଫଳାଫଳ","ତଥ୍ୟ ସମୂହ"]:views;
  const [method,setMethod]=useState(0);
  const [view, setView] = useState(0),
    [doc, setDoc] = useState(() => make(0)),
    [mode, setMode] = useState(0),
    [filter, setFilter] = useState(""),
    [modal, setModal] = useState(""),
    [selection, pick] = useState(null),
    [history, setHistory] = useState([]),
    [future, setFuture] = useState([]),
    [format, setFormat] = useState("text"),
    [error, warn] = useState(""),
    [last, notify] = useState("");
  const {data,write,refresh,busy,ready,error:syncError}=useVisitor()
  const docs=data??[]
  const timer = useRef(null);
  async function persist(title){
    const clean=title.trim();
    if(!clean)return warn("Enter a title.");
    const previous=docs.find(d=>d.name===clean);
    if(previous&&!confirm("Replace the saved copy of "+clean+" with this draft?"))return;
    try{
      const next={name:clean,text,spans};
      await write([next,...docs.filter(d=>d.name!==clean)]);
      setDoc(next);close();notify("Document saved");
      clearTimeout(timer.current);timer.current=setTimeout(()=>notify(""),2600);
    }catch(e){warn(e.message)}
  }
  async function removeDocument(name){
    if(!confirm("Remove "+name+" from your visitor library?"))return;
    try{await write(docs.filter(d=>d.name!==name));warn("")}catch(e){warn(e.message)}
  }
  const { text, name, spans } = doc;
  const tokens = useMemo(() => tokenize(text), [text]);
  const [review,setReview]=useState(null);
  const [included,include]=useState(new Set());
  const reviewId=useRef(0);
  async function openReview(e){
    const file=e.currentTarget.files[0];
    if(!file)return;
    const id=++reviewId.current;
    e.currentTarget.value="";
    warn("");setReview(null);include(new Set());
    try{
      if(file.size>2000000)throw Error("Choose an annotation file under 2 MB.");
      const changes=reviewerChanges(doc,await file.text());
      if(id===reviewId.current)setReview(changes);
    }catch(err){if(id===reviewId.current)warn(err.message)}
  }
  const [batch,setBatch]=useState(null);
  const [processing,processFiles]=useState(false);
  const [batchError,setBatchError]=useState("");
  async function runBatch(event){
    const files=Array.from(event.currentTarget.files);
    event.currentTarget.value="";
    if(!files.length)return;
    setBatchError("");setBatch(null);processFiles(true);
    try{
      if(files.length>20||files.some(f=>f.size>750000||!/[.](json|txt)$/i.test(f.name)))
        throw Error("Choose up to 20 TXT or JSON notes under 750 KB each.");
      const data=await Promise.all(files.map(async f=>({name:f.name,text:await f.text()})));
      setMethod(0);setBatch(evaluate(data,weights));
    }catch{setBatchError("Check the file type and content. Use up to 20 TXT or annotated JSON files with 1–5,000 characters per note.");}
    finally{processFiles(false);}
  }
  const metric=value=>value==null?"N/A":(value*100).toFixed(1)+"%";
  const predictions = useMemo(() => suggest(tokens), [tokens]);
  const rows = useMemo(() => bio(tokens, spans), [tokens, spans]);
  const entityText = ({ from, to }) =>
    text.slice(tokens[from].start, tokens[to].end);
  const close = () => {
    reviewId.current++;setReview(null);include(new Set());
    setModal("");
    pick(null);
    warn("");
  };
  function display(next, keepView = false) {
    setDoc(next);
    if (!keepView) {
      setMode(0);
      setEntityQuery("");
      setFilter("");
    }
    close();
  }
  function load(next) {
    setHistory((h) => [...h.slice(-19), doc]);
    setFuture([]);
    display(next, doc.text === next.text);
  }
  const tag = (s, type) => {
    load({ ...doc, spans: change(spans, s.from, s.to, type) });
  };
  const select = (s) => {
    pick(s);
    setModal("Annotate selection");
  };
  const input = () => {
    setFormat("text");
    setModal("Add text");
  };
  const changeView = (i) => {
    setView(i);
    requestAnimationFrame(()=>document.querySelector(".hero h1")?.focus({preventScroll:true}));
    window.scrollTo(0, 0);
  };
  function importText(value, format) {
    const raw = value.trim();
    if (!raw) return warn("Add text to continue.");
    try {
      const obj =
        format === "json" ? readJson(raw) : format === "bio"
          ? readBio(raw)
          : { text: raw, spans: suggest(tokenize(raw)) };
      load({ ...obj, name: format === "text" ? "Custom text" : "Imported " + format.toUpperCase() });
    } catch (err) {
      warn(err.message);
    }
  }
  function exportData(fmt) {
    const data =
      fmt === "json"
        ? JSON.stringify(
            {
              text,
              entities: spans.map((s) => ({
                text: entityText(s),
                label: s.type,
                start: tokens[s.from].start,
                end: tokens[s.to].end,
              })),
              tokens: rows,
            },
            null,
            2,
          )
        : fmt === "csv" ? writeCsv(rows) : writeBio(text, rows);
    download(
      "odia-annotation." + fmt,
      data,
      fmt === "json" ? "application/json" : fmt === "csv" ? "text/csv;charset=utf-8" : "text/plain",
    );
    close();
    notify("Exported " + fmt.toUpperCase() + " file");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(""), 2600);
  }
  const [entityQuery,setEntityQuery]=useState("");
  const searchable = useMemo(() => spans.map(s =>
    [entityText(s), s.type, lookup[s.type][1]].join(" ").normalize().toLowerCase()
  ), [spans, text, tokens]);
  const needle = entityQuery.trim().normalize().toLowerCase();
  const matching = useMemo(() => spans.filter((s, index) =>
    (!filter || s.type === filter) && (!needle || searchable[index].includes(needle))
  ), [filter, needle, searchable, spans]);
  const jumpTo = (id) => {
    const target=document.getElementById(id);
    if(!target)return;
    if(id==="batch-files")target.open=true;
    const focus=id==="batch-files"?target.querySelector("summary"):target;
    focus.focus({preventScroll:true});
    target.scrollIntoView({block:"start"});
  };
  const marked = [];
  let pos = 0;
  for (const s of spans) {
    const a = tokens[s.from].start,
      b = tokens[s.to].end;
    marked.push(
      text.slice(pos, a),
      <button
        class={"marked" + (filter && filter !== s.type ? " faded" : "")}
        style={theme(s.type)}
        onClick={() => select(s)}
      >
        {text.slice(a, b)}
        <span>{s.type}</span>
      </button>,
    );
    pos = b;
  }
  marked.push(text.slice(pos));
  return (
    <>
      <a class="skip-lab" href="#lab-main" lang={odia?"or":"en"}>{tr("Skip to content","ମୁଖ୍ୟ ବିଷୟକୁ ଯାଆନ୍ତୁ")}</a>
      <header class="top">
        <div class="shell between">
          <button class="brand" onClick={() => changeView(0)}>
            <img src="/icon.svg?v=2" width="39" height="39" alt=""/>Odia Clinical NER
          </button>
          <nav>
            {titles.map((v, i) => (
              <button
                class={i === view ? "active" : ""}
                aria-pressed={i === view}
                onClick={() => changeView(i)}
              >
                {v}
              </button>
            ))}
          </nav>
          <div class="row top-actions"><Appearance/><button class="about" aria-label="Project notes" onClick={() => setModal("Project notes")}>
            <BookOpen />
            <span>Project notes</span>
          </button></div>
        </div>
      </header>
      <main class="shell" id="lab-main" tabIndex={-1}>
        <section class="hero">
          <div>
            <p class="eyebrow">
              Odia <i /> Clinical NLP research
            </p>
            <h1 tabIndex={-1} lang={odia?"or":"en"}>{titles[view]}</h1>
            <button class="lab-language" lang={odia?"en":"or"} onClick={()=>{
              language(!odia);
              try{localStorage.setItem("odia.controls",odia?"en":"or")}catch{/* Session only */}
            }}>{odia?"English controls":"ଓଡ଼ିଆରେ ଦେଖନ୍ତୁ"}</button>
            <p>
              {
                [
                  "Review suggested entities, correct labels and export annotated Odia text.",
                  "Explore the team’s findings and the separate MuRIL training run.",
                  "Explore the corpus and the seven entity types used for annotation.",
                ][view]
              }
            </p>
          </div>
          <Ribbon />
        </section>
        {view === 0 ? (
          <>
            <nav class="lab-jump" aria-label="Annotation tools" lang={odia?"or":"en"}>
              <button onClick={()=>jumpTo("batch-files")}>{tr("Batch","ଫାଇଲ୍")}</button>
              <button onClick={()=>jumpTo("clinical-note")}>{tr("Text","ପାଠ୍ୟ")}</button>
              <button onClick={()=>jumpTo("entity-list")}>{tr("Entities","ସତ୍ତା")} <b>{matching.length}</b></button>
              <button onClick={()=>jumpTo("lab-actions")}>{tr("Tools","ଉପକରଣ")}</button>
            </nav>
            <details class="batch-panel" id="batch-files">
                <summary>{tr("Batch annotation and evaluation","ଏକାଧିକ ଫାଇଲ୍‌ର ଟୀକାକରଣ ଓ ମୂଲ୍ୟାଙ୍କନ")} <span>{tr("Up to 20 files","ସର୍ବାଧିକ ୨୦ଟି ଫାଇଲ୍")}</span></summary>
                <p>Choose up to 20 fictional TXT notes or reviewed JSON annotations. Processing stays on this device. Only reviewed JSON counts toward the scores.</p>
                <input type="file" multiple accept=".txt,.json" aria-label="Batch files" disabled={processing} onChange={runBatch}/>
                {processing&&<p role="status">Reading files…</p>}
                {batchError&&<p role="alert">{batchError}</p>}
                {batch&&<div>
                  <p role="status">{batch.documents.length} processed · {batch.reviewed} reference files</p>
                  {!!batch.reviewed&&<p>Exact span and label matches · Precision {metric(batch.precision)} · Recall {metric(batch.recall)} · F1 {metric(batch.f1)}</p>}
                  {batch.comparison&&<section class="model-race">
                    <h3>{tr("Compare methods","ପଦ୍ଧତିଗୁଡ଼ିକର ତୁଳନା")}</h3>
                    {batch.comparison.map((row,i)=><button key={row.method} aria-pressed={method===i} onClick={()=>setMethod(i)}>
                      <strong>{row.method}</strong><b>F1 {metric(row.f1)}</b>
                      <span>{row.matches} matched · {row.expected-row.matches} missed · {row.predicted-row.matches} extra</span>
                    </button>)}
                    <p>{tr("Vocabulary uses exact matches. Context uses the local sequence model. Combined keeps vocabulary matches first. These scores only describe your reviewed files.","ଏହି ଫଳାଫଳ କେବଳ ଆପଣ ଯାଞ୍ଚ କରିଥିବା ଫାଇଲ୍ ପାଇଁ।")}</p>
                    <button class="btn" onClick={()=>download("odia-metrics.csv",metricsCSV(batch),"text/csv")}>{tr("Export metrics CSV","ଫଳାଫଳ CSV ନିଅନ୍ତୁ")}</button>
                  </section>}
                  {batch.comparison?.[method]&&<details>
                    <summary><b>{tr("Results by label","ପ୍ରକାର ଅନୁସାରେ ଫଳାଫଳ")}</b> · {batch.comparison[method].method}</summary>
                    {!batch.comparison[method].byLabel.length&&<p>No reference or predicted entities.</p>}
                    <div class="batch-results">{batch.comparison[method].byLabel.map(row=><article key={row.label}>
                      <strong>{row.label}</strong><span>{row.matches} matched · {row.missed} missed · {row.extra} extra</span>
                      <small>Precision {metric(row.precision)} · Recall {metric(row.recall)} · F1 {metric(row.f1)}</small>
                    </article>)}</div>
                  </details>}
                  <button class="btn primary" onClick={()=>download("odia-batch.json",JSON.stringify(batch,null,2),"application/json")}>{tr("Download results","ଫଳାଫଳ ନିଅନ୍ତୁ")}</button>
                  <button class="btn" onClick={()=>setBatch(null)}>{tr("Clear results","ଫଳାଫଳ ହଟାନ୍ତୁ")}</button>
                </div>}
              </details>
            <div class="doc-tools" id="lab-actions" role="group" aria-label="Document tools" tabIndex={-1}>
              <button class="btn" onClick={()=>setModal("My documents")}><Database/>{tr("My documents","ମୋର ଦସ୍ତାବିଜ")}</button>
              <button class="btn primary" onClick={()=>setModal("Save document")}>{tr("Save document","ସଂରକ୍ଷଣ କରନ୍ତୁ")}</button>
              <button class="btn compare-labels" onClick={()=>setModal("Compare annotations")}>{tr("Compare annotations","ଟୀକା ତୁଳନା କରନ୍ତୁ")}</button>
              <small>{busy?"Saving…":syncError?"Storage unavailable":!ready?"Connecting…":"Saved here for 30 days. Use fictional notes only."}</small>
            </div>
            {syncError&&<p role="alert">{syncError} <button class="btn" onClick={refresh}>Refresh</button></p>}
            <div class="toolbar between wrap">
              <div class="row wrap">
                <button
                  class="btn sample"
                  onClick={() => setModal("Choose an example")}
                >
                  <FileText />
                  {name}
                  <ChevronDown />
                </button>
                <button class="new" onClick={input}>
                  <Plus />
                  {tr("Add text","ପାଠ୍ୟ ଯୋଡ଼ନ୍ତୁ")}
                </button>
              </div>
              <div class="row">
                <button
                  class="square"
                  title="Undo last change"
                  aria-label="Undo last change"
                  disabled={!history.length}
                  onClick={() => {
                    setFuture([...future, doc]);
                    setHistory(history.slice(0, -1));
                    display(history.at(-1), doc.text === history.at(-1).text);
                  }}
                >
                  <Undo2 />
                </button>
                <button
                  class="square"
                  title="Redo last change"
                  aria-label="Redo last change"
                  disabled={!future.length}
                  onClick={() => {
                    setHistory([...history, doc]);
                    setFuture(future.slice(0, -1));
                    display(future.at(-1), doc.text === future.at(-1).text);
                  }}
                >
                  <Redo2 />
                </button>
                <button
                  class="btn primary"
                  onClick={() => setModal("Export annotations")}
                >
                  <Download />
                  Export
                  <ChevronDown />
                </button>
              </div>
            </div>
            <div class="workspace">
              <section class="panel editor" id="clinical-note" tabIndex={-1} aria-label="Annotation editor">
                <div class="between edithead wrap">
                  <div>
                    <h2>{tr("Clinical text","ଚିକିତ୍ସା ସମ୍ବନ୍ଧୀୟ ପାଠ୍ୟ")}</h2>
                    <small class="hint">
                      {name.startsWith("Imported")
                        ? "Imported annotations"
                        : "Context model + vocabulary"}
                    </small>
                  </div>
                  <div class="seg">
                    {["Highlights", "BIO tags"].map((m, i) => (
                      <button
                        aria-pressed={mode === i} class={mode === i ? "pressed" : ""}
                        onClick={() => setMode(i)}
                      >
                        {i ? <Braces /> : <Highlighter />}
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                {!mode ? (
                  <>
                    <div class="note" lang="or" role="region" tabIndex={0} aria-label="Clinical text">
                      {marked}
                    </div>
                    <div class="between notefoot wrap">
                      <small>
                        {tokens.length} tokens &nbsp; · &nbsp; {spans.length}{" "}
                        entities
                      </small>
                      <button
                        onClick={() => {
                          pick({ from: 0, to: 0 });
                          setModal("Annotate selection");
                        }}
                      >
                        <Plus />
                        Label tokens
                      </button>
                    </div>
                  </>
                ) : (
                  <div class="biolist">
                    <div class="brow cap">
                      <span>Index</span>
                      <span>Token</span>
                      <span>BIO tag</span>
                      <span>Entity</span>
                    </div>
                    {rows.map(({ word, tag }, i) => {
                      const type = tag.slice(2);
                      return (
                        <button
                          class="brow"
                          onClick={() =>
                            select(
                              spans.find((s) => i >= s.from && i <= s.to) || {
                                from: i,
                                to: i,
                              },
                            )
                          }
                        >
                          <small>{i + 1}</small>
                          <span lang="or">{word}</span>
                          <b style={type ? theme(type) : {}}>{tag}</b>
                          <small>{lookup[type]?.[1] || "Outside"}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div class="legend">
                  <div class="between">
                    <h3>{tr("Entity types","ସତ୍ତାର ପ୍ରକାର")}</h3>
                    {filter && (
                      <button onClick={() => setFilter("")}>{tr("Show all","ସବୁ ଦେଖନ୍ତୁ")}</button>
                    )}
                  </div>
                  <div class="row wrap">
                    {kinds.map(([id, title]) => (
                      <button
                        style={theme(id)}
                        aria-pressed={filter === id}
                        onClick={() => {
                          setFilter(id === filter ? "" : id);
                          setMode(0);
                        }}
                      >
                        <i />
                        {title} · {spans.filter(s=>s.type===id).length}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
              <section class="panel entities" id="entity-list" tabIndex={-1} aria-label="Entity search">
                <div class="between">
                  <h2>
                    {filter ? lookup[filter][1] : "Entity list"}{" "}
                    <small role="status" aria-atomic="true">{matching.length} / {spans.length}</small>
                  </h2>
                  <Tags size={18} />
                </div>
                <input type="search" class="entity-find" aria-label="Find an entity" placeholder={tr("Find text or label","ପାଠ୍ୟ ବା ଲେବେଲ୍ ଖୋଜନ୍ତୁ")} value={entityQuery} onInput={e=>setEntityQuery(e.currentTarget.value)}
                  aria-controls="entity-results" onKeyDown={e=>{
                    if(e.isComposing)return;
                    if(e.key==="ArrowDown" && matching.length){
                      e.preventDefault();
                      document.querySelector("#entity-results .entity")?.focus();
                    }else if(e.key==="Escape" && entityQuery){
                      e.preventDefault();
                      setEntityQuery("");
                    }
                  }}/>
                {(filter||entityQuery)&&<button class="entity-reset" onClick={()=>{
                  setFilter("");setEntityQuery("");
                  document.querySelector(".entity-find")?.focus({preventScroll:true});
                }}>{tr("Clear search and filters","ଖୋଜା ଓ ଫିଲ୍ଟର୍ ହଟାନ୍ତୁ")}</button>}
                <div id="entity-results" class="entityscroll" key={filter+":"+entityQuery} onKeyDown={e=>{
                  if(e.key==="Escape" || (e.key==="ArrowUp" && e.target===e.currentTarget.firstElementChild)){
                    e.preventDefault();
                    document.querySelector(".entity-find")?.focus();
                  }else if(e.key==="ArrowDown" || e.key==="ArrowUp"){
                    const next=e.key==="ArrowDown"?e.target.nextElementSibling:e.target.previousElementSibling;
                    if(next){e.preventDefault();next.focus()}
                  }
                }}>
                  {matching
                    .map((s) => (
                      <button
                        class="entity"
                        style={theme(s.type)}
                        onClick={() => select(s)}
                      >
                        <i />
                        <span lang="or">{entityText(s)}</span>
                        <b>{s.type}</b>
                        <ChevronRight />
                      </button>
                    ))}
                  {!matching.length && (
                    <p class="empty">
                      {entityQuery?"No matches. Try a different name or label.":"No matching labels. Use Label tokens to add one."}
                    </p>
                  )}
                </div>
              </section>
            </div>
            <aside class="foot row">
              <Info size={17} />
              <p>
                A local sequence model trained on synthetic examples supplements vocabulary matches.
                Review every suggestion. Use fictional text only. Save your edits to the library or export a file.
              </p>
            </aside>
          </>
        ) : view === 1 ? (
          <Results />
        ) : (
          <Dataset />
        )}
        <footer class="between wrap">
          <span>Odia Clinical NER · College project</span>
          <button onClick={() => setModal("Project notes")}>
            About the team <ArrowUpRight />
          </button>
        </footer>
      </main>
      {last && (
        <div class="toast" role="status">
          {last}
        </div>
      )}
      {modal && (
        <Modal key={modal} title={modal} close={close}>
          {modal==="Save document"&&<form onSubmit={e=>{e.preventDefault();persist(e.currentTarget.elements.title.value)}}>
            <label>Document title<input required maxLength={80} name="title" defaultValue={name}/></label>
            <p class="sub">Saves text and labels in your visitor library. Only use fictional notes.</p>
            {error&&<p role="alert">{error}</p>}
            <div class="actions"><button type="button" class="btn" onClick={close}>Cancel</button><button disabled={busy||!ready} class="btn primary">{busy?"Saving…":"Save to library"}</button></div></form>}
          {modal==="Compare annotations"&&<>
            <label class="import-file">Reviewer’s JSON for this note
              <input type="file" accept=".json" aria-label="Reviewer JSON" onChange={openReview}/>
            </label>
            {error&&<p role="alert" class="error">{error}</p>}
            {review&&<p role="status">{review.length?review.length+" differences · "+included.size+" selected":"Both annotations match."}</p>}
            {!!review?.length&&<>
              <div class="label-changes">{review.map(({span,replace},index)=>
                <label key={index}>
                  <input type="checkbox" checked={included.has(index)} onChange={()=>{
                    const next=new Set(included);
                    if(!next.delete(index))next.add(index);
                    include(next);
                  }}/>
                  <span>{replace.length?replace.map(item=>entityText(item)+" ("+item.type+")").join(", "):"Unlabeled"}
                    <b>{span?" → "+entityText(span)+" ("+span.type+")":" → Remove label"}</b>
                  </span>
                </label>)}</div>
              <div class="actions"><button class="btn" onClick={close}>Cancel</button>
                <button class="btn primary" disabled={!included.size} onClick={()=>load(applyReview(doc,review.filter((_,i)=>included.has(i))))}>Apply selected</button>
              </div>
            </>}
          </>}
          {modal==="My documents"&&<>
           {!docs.length&&<p>No saved notes yet. Use Save document to add one.</p>}
           {docs.map(d=><div class="doc-item" key={d.name}>
             <button class="example" onClick={()=>load(d)}><span><b>{d.name}</b><small>{d.spans.length} labels</small></span></button>
             <button class="btn" aria-label={"Delete "+d.name} disabled={busy||!ready} onClick={()=>removeDocument(d.name)}><Trash2/></button>
           </div>)}
           {error&&<p role="alert">{error}</p>}
          </>}
          {modal === "Choose an example" && (
            <>
              {samples.map(([t, ex], i) => (
                <button class="example" onClick={() => load(make(i))}>
                  <span>
                    {t}
                    <small lang="or">{ex.slice(0, 42)}…</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              <p class="sub">
                These fictional examples illustrate the labels. You can undo
                switching examples.
              </p>
            </>
          )}
          {modal === "Add text" && (
            <form onSubmit={(e) => {
              e.preventDefault();
              importText(new FormData(e.currentTarget).get("text"), format);
            }}>
              <label class="import-file">
                Open a saved annotation file
                <input type="file" accept=".json,.bio,.txt" onChange={async (e) => {
                  const input = e.currentTarget;
                  const file = input.files[0];
                  if (!file) return;
                  input.value = "";
                  if (file.size > 2000000) return warn("Choose a file under 2 MB.");
                  try {
                    const value = await file.text();
                    if (input.isConnected) importText(value, /\.json$/i.test(file.name) ? "json" : "bio");
                  } catch {
                    warn("Could not open the file. Try pasting the contents.");
                  }
                }} />
                <small>JSON or BIO · up to 2 MB</small>
              </label>
              <div class="seg">
                {["text", "bio", "json"].map((f) => (
                  <button
                    type="button"
                    aria-pressed={f === format} class={f === format ? "pressed" : ""}
                    onClick={() => {
                      setFormat(f);
                      warn("");
                    }}
                  >
                    {f === "text" ? "Odia text" : f.toUpperCase()}
                  </button>
                ))}
              </div>
              <label>
                {format === "text"
                  ? "Enter fictional Odia text"
                  : format === "json" ? "Paste an exported annotation" : "One token and BIO label per line"}
                <textarea
                  key={format}
                  lang="or"
                  name="text"
                  rows="6"
                  maxLength={format === "text" ? 5000 : format === "json" ? 2000000 : 60000}
                  required
                  placeholder={
                    format === "text"
                      ? "ଏଠାରେ ଲେଖନ୍ତୁ…"
                      : format === "json" ? "Paste JSON…" : "ସୁନୀତା B-PER\nଦାସ I-PER\nଆଜି O"
                  }
                />
              </label>
              <small>
                Labels are predicted on this device. Only saved documents are sent to the server. Do not enter real patient data.
              </small>
              {error && (
                <p role="alert" class="error">
                  {error}
                </p>
              )}
              <div class="actions">
                <button type="button" class="btn" onClick={close}>
                  Cancel
                </button>
                <button class="btn primary">
                  {format === "text" ? "Suggest labels" : "Import annotations"}
                  <ArrowRight />
                </button>
              </div>
            </form>
          )}
          {modal === "Export annotations" && (
            <>
              <p>
                Export {tokens.length} tokens and {spans.length} entities.
              </p>
              {[
                ["csv", "CSV spreadsheet", "Token, BIO label and UTF-16 offsets"],
                ["bio", "BIO text", "One token and label per line"],
                ["json", "JSON", "Includes text, labels and UTF-16 offsets"],
              ].map(([fmt, title, info]) => (
                <button class="example" onClick={() => exportData(fmt)}>
                  <span>
                    {title}
                    <small>{info}</small>
                  </span>
                  <FileDown />
                </button>
              ))}
            </>
          )}
          {selection && (
            <>
              <small>
                Select the first and last token, then choose a label. This
                replaces overlapping labels.
              </small>
              <div class="row">
                {["from", "to"].map((k) => (
                  <label>
                    {k === "from" ? "First token" : "Last token"}
                    <select
                      lang="or"
                      value={selection[k]}
                      onChange={(e) => {
                        const n = +e.currentTarget.value;
                        pick({
                          ...selection,
                          [k]: n,
                          ...(k === "from" && n > selection.to
                            ? { to: n }
                            : {}),
                        });
                      }}
                    >
                      {tokens.map((t, i) => (
                        <option
                          disabled={k === "to" && i < selection.from}
                          value={i}
                          selected={selection[k] === i}
                        >
                          {i + 1}. {t.word}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <p class="quote" lang="or">
                {entityText(selection)}
              </p>
              {checks[selection.type]?.total >= 20 && predictions.some(s => s.type===selection.type && s.from===selection.from && s.to===selection.to) &&
                <p>In synthetic tests, {checks[selection.type].right} of {checks[selection.type].total} suggested {selection.type} spans matched the reference exactly. Test vocabulary overlaps training. This is a label average, not confidence in this selection.</p>}
              <div class="choices">
                {kinds.map(([id, title]) => (
                  <button style={theme(id)} onClick={() => tag(selection, id)}>
                    <i />
                    {title}
                    {selection.type === id && <Check />}
                  </button>
                ))}
              </div>
              <div class="actions">
                <button class="danger" onClick={() => tag(selection, null)}>
                  <Trash2 />
                  Clear label
                </button>
              </div>
            </>
          )}
          {modal === "Project notes" && (
            <>
              <p>
                <strong>
                  Named Entity Recognition on Clinical Data for Odia Language
                </strong>
              </p>
              <p>
                June 2025 · Institute of Technical Education and Research,
                Siksha ‘O’ Anusandhan, Bhubaneswar
              </p>
              <p>
                Our team compared IndicBERT, MuRIL, XLM-RoBERTa-base and
                XLM-RoBERTa-large for identifying entities in Odia clinical
                text.
              </p>
              <p class="sub">
                This interactive companion uses fictional examples and editable
                model suggestions. Research results are transcribed from the project
                report and the separate Colab notebook. Use fictional text only.
              </p>
              <div class="actions">
                <a
                  class="btn source"
                  href="https://github.com/aprameya-official/Odia-Clinical-NER"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub <ArrowUpRight />
                </a>
                <button
                  class="btn primary"
                  onClick={() => {
                    close();
                    changeView(1);
                  }}
                >
                  See model results <ArrowRight />
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
function Stats({ values }) {
  return (
    <div class="stats">
      {values.map(([label, n]) => (
        <div>
          <small>{label}</small>
          <strong>{n}</strong>
          {typeof n==="string"&&/^0[.][0-9]+$/.test(n)&&<progress aria-label={label} max="1" value={Number(n)}/>}
        </div>
      ))}
    </div>
  );
}
function Results() {
  const [index, setIndex] = useState(6);
  const epoch = results.epochs[index];
  return (
    <div class="research">
      <div class="research-nav" role="group" aria-label="Model results sections">
        {["Team report","Validation","Test set"].map((label,i)=><button onClick={e=>{
          const panel=e.currentTarget.parentElement.parentElement.querySelectorAll("section")[i];
          panel.tabIndex=-1;panel.focus({preventScroll:true});panel.scrollIntoView({block:"start"});
        }}>{label}</button>)}
      </div>
      <section class="panel">
        <div class="eyebrow">Team report · June 2025</div>
        <h2>XLM-RoBERTa-large</h2>
        <p>
          The strongest model in the team’s comparison with IndicBERT, MuRIL and
          XLM-RoBERTa-base.
        </p>
        <Stats
          values={[
            ["Precision", "0.93"],
            ["Recall", "0.85"],
            ["F1 score", "0.89"],
          ]}
        />
      </section>
      <section class="panel">
        <div class="eyebrow">Separate notebook · Validation</div>
        <h2>MuRIL large cased</h2>
        <p>
          Ten epochs using Hugging Face Transformers and seqeval. Choose an
          epoch to inspect it. This run used a different sentence count, so its
          F1 scores are not directly comparable to the team benchmark.
        </p>
        <div class="chart" style={{"--epochs":results.epochs.length}}>
          {results.epochs.map(([n, , , , f], i) => (
            <button
              onClick={() => setIndex(i)}
              aria-pressed={index === i}
              title={"Epoch " + n + " · F1 " + f}
            >
              <small>{(f * 100).toFixed(1)}</small>
              <span style={{ height: (f - 0.89) * 2400 + "px" }} />
              <b>{n}</b>
            </button>
          ))}
        </div>
        <small>
          Validation F1 (%) by epoch · bars start at 89% · peak at epoch 7
        </small>
        <Stats
          values={[
            ["Epoch", epoch[0]],
            ["F1", epoch[4].toFixed(4)],
            ["Precision", epoch[5].toFixed(4)],
            ["Recall", epoch[6].toFixed(4)],
          ]}
        />
      </section>
      <section class="panel">
        <div class="eyebrow">MuRIL notebook · Test set</div>
        <h2>Token classification</h2>
        <p>
          On 689 test sentences, token accuracy was 91.55% and weighted token F1
          was 0.9131. Both include the outside tag. The model missed all eight
          I-BOD tokens. I-LOC had no test examples in the printed report.
        </p>
        <div class="table" role="region" tabIndex={0} aria-label="Scrollable research table">
          <table>
            <thead>
              <tr>
                {["Tag", "Precision", "Recall", "F1", "Support"].map((t) => (
                  <th>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.report.map((row) => (
                <tr>
                  {row.map((x) => (
                    <td>{x}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
function Dataset() {
  return (
    <div class="research">
      <section class="panel">
        <div class="eyebrow">Team report</div>
        <h2>Odia clinical corpus</h2>
        <Stats
          values={[
            ["Sentences", "6,980"],
            ["Tokens", "87,517"],
            ["Entity types", 7],
          ]}
        />
        <p>
          The team manually labelled person names, diseases, symptoms,
          medications, treatments, anatomical locations and body parts. The
          eighth category, O, marks text outside an entity.
        </p>
      </section>
      <section class="panel">
        <div class="eyebrow">MuRIL notebook</div>
        <h2>6,886 sentences in this run</h2>
        <p>
          The notebook loaded a BIO file with fewer sentences than the report
          describes. The sources do not explain the difference.
        </p>
        <Stats
          values={[
            ["Training", "5,508"],
            ["Validation", "689"],
            ["Test", "689"],
          ]}
        />
        <h3>Label counts before tokenization</h3>
        <p>
          B marks the beginning of an entity and I marks subsequent words in
          that entity. The notebook also counted 46,465 outside tokens.
        </p>
        <div class="table" role="region" tabIndex={0} aria-label="Scrollable research table">
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Code</th>
                <th>Beginning</th>
                <th>Inside</th>
              </tr>
            </thead>
            <tbody>
              {kinds.map(([k, t]) => (
                <tr style={theme(k)}>
                  <td>
                    <i />
                    {t}
                  </td>
                  <td>{k}</td>
                  <td>{fixed(results.counts["B-" + k])}</td>
                  <td>{fixed(results.counts["I-" + k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
render(<App />, document.getElementById("root"));
