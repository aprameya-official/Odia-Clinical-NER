import {tokenize,readJson} from "./entities.mjs";
import {suggest} from "./entities.mjs";
import {assist,predict} from "./tagger.mjs";

function score(files, weights, run) {
  if(!files.length || files.length>20) throw Error("Choose 1 to 20 files.");
  const documents=[];
  const labels=new Map();
  function bucket(label){
    if(!labels.has(label))labels.set(label,{label,matches:0,missed:0,extra:0});
    return labels.get(label);
  }
  let matches=0, predicted=0, expected=0, reviewed=0;
  const key=s=>JSON.stringify([s.from,s.to,s.type]);
  for (const file of files){
    const gold=/\.json$/i.test(file.name)?readJson(file.text):null;
    const text=gold?gold.text:file.text.trim();
    if (!text || text.length>5000) throw Error("Each note needs 1 to 5,000 characters.");
    const tokens=tokenize(text), spans=run(tokens,weights);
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
    documents.push({name:file.name,text,entities:spans.map(s=>({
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
  const result=score(files,weights,assist);
  if (!result.reviewed) return result;
  // Score all three methods on exactly the same reviewed documents.
  const references=files.filter(file=>/\.json$/i.test(file.name));
  const metrics=({matches,expected,predicted,precision,recall,f1,byLabel})=>
    ({matches,expected,predicted,precision,recall,f1,byLabel});
  result.comparison=[
    {method:"Combined",...metrics(result)},
    {method:"Vocabulary",...metrics(score(references,weights,suggest))},
    {method:"Context",...metrics(score(references,weights,predict))}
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
