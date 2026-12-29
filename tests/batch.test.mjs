import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluate} from "../src/batch.mjs";
test("unlabeled notes do not inflate evaluation scores",()=>{
 const batch=evaluate([{name:"a.txt",text:"ଓଡ଼ିଆ"},{name:"b.json",text:JSON.stringify({text:"Test",entities:[]})}],{});
 assert.equal(batch.reviewed,1);
 assert.equal(batch.f1,null);
 assert.equal(batch.documents.length,2);
 assert.throws(()=>evaluate(Array(21).fill({}),{}));
 assert.throws(()=>evaluate([{name:"bad.txt",text:" "}],{}));
});
test("reviewed label with no prediction counts as missed, unreviewed notes are ignored",()=>{
  const reference={text:"Sample",entities:[{start:0,end:6,label:"PER",text:"Sample"}]};
  const batch=evaluate([{name:"a.json",text:JSON.stringify(reference)},{name:"b.txt",text:"Sample"}],{});
  assert.deepEqual(batch.byLabel,[{label:"PER",matches:0,missed:1,extra:0,precision:null,recall:0,f1:0}]);
});
