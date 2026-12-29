import {tokenize,readJson} from "./entities.mjs";
import {suggest} from "./entities.mjs";
import {combine,predict} from "./tagger.mjs";

function score(files, method) {
  const documents=[];
  const labels=new Map();
  function bucket(label){
    if(!labels.has(label))labels.set(label,{label,matches:0,missed:0,extra:0});
    return labels.get(label);
  }
  let matches=0, predicted=0, expected=0, reviewed=0;
  const key=s=>JSON.stringify([s.from,s.to,s.type]);
  for (const file of files){
    const {gold,text,tokens}=file;
    const spans=file[method];
    if(gold){
      const target=new Set(gold.spans.map(key));
      reviewed++;
      expected+=target.size;
      predicted+=spans.length;
      const found=new Set(spans.map(key));
      for(const s of gold.spans)if(!found.has(key(s)))bucket(s.type).missed++;
      for(const s of spans){
        if(target.has(key(s))){matches++;bucket(s.type).matches++}
        else bucket(s.type).extra++;
      }
    }
    if(method==="combined")documents.push({name:file.name,text,entities:spans.map(s=>({
      start:tokens[s.from].start,end:tokens[s.to].end,label:s.type,
      text:text.slice(tokens[s.from].start,tokens[s.to].end)
    }))});
  }
  const byLabel=Array.from(labels.values(),row=>{
    const {matches:m,missed,extra}=row;
    return {...row,precision:m+extra?m/(m+extra):null,recall:m+missed?m/(m+missed):null,
      f1:2*m/(2*m+extra+missed)};
  }).sort((a,b)=>a.label.localeCompare(b.label));
  return {documents,byLabel,reviewed,matches,expected,predicted,
    precision:predicted?matches/predicted:null, recall:expected?matches/expected:null,
    f1:predicted+expected?2*matches/(predicted+expected):null};
}
export function evaluate(files, weights) {
  if(!files.length || files.length>20) throw Error("Choose 1 to 20 files.");
  // Only one inference per method and note. No document cache survives the batch.
  const prepared=files.map(file=>{
    const gold=/[.]json$/i.test(file.name)?readJson(file.text):null;
    const text=gold?gold.text:file.text.trim();
    if(!text || text.length>5000)throw Error("Each note needs 1 to 5,000 characters.");
    const tokens=tokenize(text);
    const vocabulary=suggest(tokens),context=predict(tokens,weights);
    return {name:file.name,gold,text,tokens,vocabulary,context,combined:combine(vocabulary,context)};
  });
  const result=score(prepared,"combined");
  if (!result.reviewed) return result;
  const references=prepared.filter(file=>file.gold);
  const metrics=({matches,expected,predicted,precision,recall,f1,byLabel})=>
    ({matches,expected,predicted,precision,recall,f1,byLabel});
  result.comparison=[
    {method:"Combined",...metrics(result)},
    {method:"Vocabulary",...metrics(score(references,"vocabulary"))},
    {method:"Context",...metrics(score(references,"context"))}
  ];
  return result;
}

// Only fixed method names, validated labels and aggregate measurements leave the lab.
export function metricsCSV(batch) {
  const rows=["method,label,matched,missed,extra,precision,recall,f1"];
  for (const m of batch.comparison??[]) {
    const overall={...m,label:"All",missed:m.expected-m.matches,extra:m.predicted-m.matches};
    for(const r of [overall,...m.byLabel])
      rows.push([m.method,r.label,r.matches,r.missed,r.extra,r.precision,r.recall,r.f1].join(","));
  }
  return rows.join("\r\n")+"\r\n";
}

// Compare exact token ranges. Adjacent labels are independent; an overlapping
// replacement is shown explicitly and applied only on the reviewer's request.
export function reviewerChanges(doc,raw){
  const other=readJson(raw);
  if(other.text!==doc.text)throw Error("This review belongs to a different note. Open the matching text first.");
  const overlaps=(a,b)=>a.from<=b.to&&a.to>=b.from;
  const same=(a,b)=>a.from===b.from&&a.to===b.to&&a.type===b.type;
  const changes=[];
  for(const span of other.spans){
    if(doc.spans.some(s=>same(s,span)))continue;
    changes.push({span,replace:doc.spans.filter(s=>overlaps(s,span))});
  }
  for(const span of doc.spans){
    if(!other.spans.some(s=>overlaps(s,span)))changes.push({span:null,replace:[span]});
  }
  return changes;
}

export function applyReview(doc,changes){
  const removed=new Set(changes.flatMap(c=>c.replace));
  return {...doc,spans:[...doc.spans.filter(s=>!removed.has(s)),...changes.map(c=>c.span).filter(Boolean)]
    .sort((a,b)=>a.from-b.from)};
}
