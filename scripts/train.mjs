import { writeFileSync } from "node:fs";
import { kinds, tokenize, samples, suggest } from "../src/entities.mjs";
import { learn } from "../src/tagger.mjs";
// Synthetic labeled notes only. No text from users or the original study.
const extra = {
  PER: "ମନୀଷା|ସମୀର|ବିକାଶ|ସଞ୍ଜୟ|ସଞ୍ଜୁ|ଲତା|ଗୀତା|ବିମଳ|ରୀନା|ପ୍ରିୟା|ରାଧା|କମଳା|ସୁଜାତା|ବିଜୟ|ସତ୍ୟ|ସୁମନ",
  DIS: "ହୃଦରୋଗ|ଅର୍ଦ୍ଧକପାଳୀ|ଥାଇରଏଡ୍|ଟାଇଫଏଡ୍|ଆଲର୍ଜି|ରକ୍ତହୀନତା|ଚିକୁନଗୁନିଆ|ବାତରୋଗ|ଗଳଗଣ୍ଡ",
  SYM: "ମୁଣ୍ଡବ୍ୟଥା|ଝାଡ଼ା|ମୁଣ୍ଡ ଘୂରିବା|କ୍ଳାନ୍ତି|ଅସ୍ଥିରତା|ଶ୍ୱାସକଷ୍ଟ|କମ୍ପନ|କୁଣ୍ଡିଆ|ଚକ୍କର|ଅରୁଚି|ନିଦ୍ରାହୀନତା",
  MED: "ଆଜିଥ୍ରୋମାଇସିନ|ସେଟିରିଜିନ|ଓମେପ୍ରାଜୋଲ|ମେଟ୍ରୋନିଡାଜୋଲ|ଡାଇକ୍ଲୋଫେନାକ|ଆଟୋର୍ଭାଷ୍ଟାଟିନ୍",
  TRE: "ବିକିରଣ ଚିକିତ୍ସା|ଅମ୍ଳଜାନ ଚିକିତ୍ସା|ରକ୍ତ ସଞ୍ଚାର|ପରାମର୍ଶ|ଟିକାକରଣ",
  LOC: "ଡାହାଣ ପଟରେ|ବାମ ପଟରେ|ଭିତର ପଟେ|ପଛ ପଟେ",
  BOD: "ଗଳାରେ|ପିଠି|ଆଙ୍ଗୁଠିରେ|କାନରେ|ମୁଣ୍ଡରେ|ନାକ|ପାଟିରେ|ଛାତିରେ|ଅଣ୍ଟାରେ|ବେକରେ|ଆଖିରେ|କହୁଣିରେ",
};
const sets = Object.fromEntries(
  kinds.map(([label, , , , terms]) => [
    label,
    terms.concat(extra[label].split("|")),
  ]),
);
const templates = [
  "ରୋଗୀ PER ଆଜି SYM ଅନୁଭବ କରୁଛନ୍ତି ।",
  "PER ଗତ ଦୁଇ ଦିନ ଧରି SYM ଓ SYM ଅନୁଭବ କରୁଛନ୍ତି ।",
  "PER ଙ୍କୁ DIS ହୋଇଛି ।",
  "ରୋଗୀ PER ଙ୍କର DIS ଚିହ୍ନଟ ହୋଇଛି ।",
  "ତାଙ୍କର DIS ଓ DIS ଅଛି ।",
  "PER ଗତକାଲି MED ନେଇଥିଲେ ।",
  "ସେ MED ନେଉଛନ୍ତି ।",
  "ଡାକ୍ତର MED ଔଷଧ ଲେଖିଲେ ।",
  "PER ଙ୍କ LOC BOD SYM ଅଛି ।",
  "ତାଙ୍କର BOD SYM ହେଉଛି ।",
  "PER ଙ୍କୁ TRE ଆବଶ୍ୟକ ।",
  "ରୋଗୀଙ୍କ TRE ଚାଲିଛି ।",
  "ସେ ଗତ ସପ୍ତାହରେ TRE କରାଇଛନ୍ତି ।",
  "ପୂର୍ବରୁ DIS ଥିଲା ।",
  "ସେ ଆଜି ପୁଣି ଡାକ୍ତରଙ୍କୁ ଦେଖା କଲେ ।",
  "ରୋଗୀ ଏବେ ସୁସ୍ଥ ଅଛନ୍ତି ।",
  "ଆଜି କୌଣସି ସମସ୍ୟା ନାହିଁ ।",
  "PER ଙ୍କୁ SYM ହେଉଛି ।",
  "ତାଙ୍କର LOC BOD ରେ ଆଘାତ ଲାଗିଛି ।",
  "ରୋଗୀ PER ଗତକାଲି ଆସିଥିଲେ ।",
];
let seed = 142;
function choose(arr) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return arr[seed % arr.length];
}
const docs = Array.from({ length: 720 }, (_, i) => {
  const words = [],
    spans = [];
  for (const word of templates[i % templates.length].split(" ")) {
    if (!sets[word]) {
      words.push(word);
      continue;
    }
    const from = words.length;
    words.push(...choose(sets[word]).split(" "));
    spans.push({ from, to: words.length - 1, type: word });
  }
  return { text: words.join(" "), spans };
});
for (const [, text] of samples)
  docs.push({ text, spans: suggest(tokenize(text)) });
writeFileSync("src/weights.json", JSON.stringify(learn(docs)) + "\n");
