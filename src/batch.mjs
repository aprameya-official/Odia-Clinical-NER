import {tokenize,readJson} from "./entities.mjs";
import {assist} from "./tagger.mjs";

export function evaluate(files, weights) {
  if(!files.length || files.length>20) throw Error("Choose 1 to 20 files.");
  const documents=[];
  let matches=0, predicted=0, expected=0, reviewed=0;
  const key=s=>JSON.stringify([s.from,s.to,s.type]);
  for (const file of files){
    const gold=/\.json$/i.test(file.name)?readJson(file.text):null;
    const text=gold?gold.text:file.text.trim();
    if (!text || text.length>5000) throw Error("Each note needs 1 to 5,000 characters.");
    const tokens=tokenize(text), spans=assist(tokens,weights);
    if(gold){
      const target=new Set(gold.spans.map(key));
      reviewed++;
      expected+=target.size;
      predicted+=spans.length;
      matches+=spans.filter(s=>target.has(key(s))).length;
    }
    documents.push({name:file.name,text,entities:spans.map(s=>({
      start:tokens[s.from].start,end:tokens[s.to].end,label:s.type,
      text:text.slice(tokens[s.from].start,tokens[s.to].end)
    }))});
  }
  return {documents,reviewed,matches,expected,predicted,
    precision:predicted?matches/predicted:null, recall:expected?matches/expected:null,
    f1:predicted+expected?2*matches/(predicted+expected):null};
}