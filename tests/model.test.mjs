import { test } from "node:test";
import assert from "node:assert/strict";
import { predict, assist } from "../src/tagger.mjs";
import { tokenize, suggest } from "../src/entities.mjs";
import weights from "../src/weights.json" with { type: "json" };
test("a name absent from the vocabulary is recognized in context", () => {
  const words = tokenize("ରୋଗୀ ସବିତା ଆଜି ଜ୍ୱର ଅନୁଭବ କରୁଛନ୍ତି।");
  assert.ok(!suggest(words).some((s) => s.type === "PER"));
  assert.deepEqual(predict(words, weights)[0], { type: "PER", from: 1, to: 1 });
  assert.deepEqual(
    assist(words, weights).map((s) => s.type),
    ["PER", "SYM"],
  );
});
test("outside tokens and punctuation stay unlabelled", () => {
  for (const text of ["ଆଜି କୌଣସି ସମସ୍ୟା ନାହିଁ ।", "There were no issues.", "123 !!"])
    assert.deepEqual(assist(tokenize(text), weights), []);
});
