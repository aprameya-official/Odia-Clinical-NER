// A greedy BIO sequence perceptron. Only the learned weights are shipped.
import { tokenize, bio, suggest } from "./entities.mjs";
export function features(words, i, prev) {
  const w = words[i],
    left = words[i - 1] || "^",
    right = words[i + 1] || "$";
  return [
    "bias",
    "word=" + w,
    "left=" + left,
    "right=" + right,
    "pair=" + left + "|" + right,
    "prev=" + prev,
    "transition=" + prev + "|" + w,
    "prefix=" + w.slice(0, 3),
    "suffix=" + w.slice(-3),
    "last=" + w.slice(-2),
    "script=" + (/[଀-୿]/u.test(w) ? "or" : "other"),
  ];
}
export function best(weights, x, prev) {
  const scores = { O: 0 };
  for (const feat of x)
    for (const [label, value] of Object.entries(weights[feat] || {})) {
      if (label.startsWith("I-") && prev.slice(2) !== label.slice(2)) continue;
      scores[label] = (scores[label] || 0) + value;
    }
  return Object.keys(scores).reduce(
    (best, k) => (scores[k] > scores[best] ? k : best),
    "O",
  );
}
export function learn(docs, epochs = 10) {
  const weights = {},
    total = {},
    last = {};
  let step = 0;
  function adjust(f, label, delta) {
    weights[f] ??= {};
    total[f] ??= {};
    last[f] ??= {};
    const old = weights[f][label] || 0;
    total[f][label] =
      (total[f][label] || 0) + old * (step - (last[f][label] || 0));
    weights[f][label] = old + delta;
    last[f][label] = step;
  }
  const corpus = docs.map((d) => bio(tokenize(d.text), d.spans));
  for (let e = 0; e < epochs; e++)
    for (const rows of corpus) {
      const words = rows.map((t) => t.word.normalize());
      let prev = "O";
      for (const [i, { tag }] of rows.entries()) {
        step++;
        const x = features(words, i, prev);
        const guess = best(weights, x, prev);
        if (guess !== tag)
          for (const f of x) {
            adjust(f, tag, 1);
            adjust(f, guess, -1);
          }
        prev = tag;
      }
    }
  step++;
  for (const f of Object.keys(weights))
    for (const label of Object.keys(weights[f])) {
      adjust(f, label, 0);
      weights[f][label] = Math.round((total[f][label] / step) * 100);
    }
  return weights;
}
export function predict(tokens, weights) {
  const words = tokens.map((t) => t.word.normalize());
  const spans = [];
  let prev = "O";
  for (let i = 0; i < words.length; i++) {
    const tag = /[଀-୿]/u.test(words[i])
      ? best(weights, features(words, i, prev), prev)
      : "O";
    if (tag.startsWith("B-"))
      spans.push({ from: i, to: i, type: tag.slice(2) });
    if (tag.startsWith("I-")) spans.at(-1).to = i;
    prev = tag;
  }
  return spans;
}
export function assist(tokens, weights) {
  return combine(suggest(tokens),predict(tokens,weights));
}
export function combine(known,context) {
  const occupied = new Set();
  for (const s of known) for (let i = s.from; i <= s.to; i++) occupied.add(i);
  return known
    .concat(
      context.filter((s) => {
        for (let i = s.from; i <= s.to; i++) if (occupied.has(i)) return false;
        return true;
      }),
    )
    .sort((a, b) => a.from - b.from);
}
