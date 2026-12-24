import {test} from "node:test";
import assert from "node:assert/strict";
import {writeCsv} from "../src/entities.mjs";

test("spreadsheet export preserves text and offsets and guards formulas",()=>{
  const csv = writeCsv([{word:'ଓଡ଼ିଆ,"abc"',tag:"O",start:0,end:11},{word:"=1+2",tag:"O",start:12,end:16}]);
  assert.ok(csv.includes('"ଓଡ଼ିଆ,""abc""","O","0","11"'));
  assert.ok(csv.includes('"\'=1+2"'));
});