import {test} from "node:test";
import assert from "node:assert/strict";
import {applyReview,reviewerChanges,evaluate} from "../src/batch.mjs";
import {readJson} from "../src/entities.mjs";

const raw=JSON.stringify({text:"Test case",entities:[{start:0,end:4,label:"PER",text:"Test"}]});
test("compare labels for identical text only, apply selectively and retain original",()=>{
 const doc=readJson(raw);
 assert.deepEqual(reviewerChanges(doc,raw),[]);
 assert.throws(()=>reviewerChanges({...doc,text:"Other note"},raw));
 const other=JSON.stringify({text:"Test case",entities:[{start:5,end:9,label:"PER",text:"case"}]});
 const changes=reviewerChanges(doc,other);
 assert.equal(changes.length,2);
 assert.deepEqual(applyReview(doc,changes).spans,readJson(other).spans);
 assert.equal(applyReview(doc,[changes[0]]).spans.length,2);
 assert.equal(doc.spans.length,1);
});
test("combined inference preserves the original evaluation denominator",()=>{
 const result=evaluate([{name:"reference.json",text:raw},{name:"sample.txt",text:"Test case"}],{});
 assert.deepEqual(result.comparison.map(x=>x.expected),[1,1,1]);
 assert.equal(result.documents.length,2);
});
