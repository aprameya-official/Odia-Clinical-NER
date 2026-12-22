import { tokenize, kinds } from "../src/entities.mjs";
export function validate(docs) {
  const seen = new Set();
  return docs.map(({ name, text, spans }) => {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 80 ||
      seen.has(name.trim()) ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 5000
    )
      throw Error();
    seen.add(name.trim());
    const size = tokenize(text).length;
    let last = -1;
    return {
      name: name.trim(),
      text,
      spans: spans.map(({ from, to, type }) => {
        if (
          !Number.isInteger(from) ||
          !Number.isInteger(to) ||
          from <= last ||
          from > to ||
          to >= size ||
          !kinds.some((k) => k[0] === type)
        )
          throw Error();
        last = to;
        return { from, to, type };
      }),
    };
  });
}
export function storeRows(db, data) {
  db.exec(
    "CREATE TABLE documents(id INTEGER PRIMARY KEY,name TEXT UNIQUE,body TEXT);CREATE TABLE labels(doc INTEGER REFERENCES documents,first INTEGER,last INTEGER,type TEXT,PRIMARY KEY(doc,first))",
  );
  const add = db.prepare("INSERT INTO documents VALUES(?,?,?)");
  const tag = db.prepare("INSERT INTO labels VALUES(?,?,?,?)");
  data.forEach((d, i) => {
    add.run(i, d.name, d.text);
    for (const s of d.spans) tag.run(i, s.from, s.to, s.type);
  });
}
export function loadRows(db) {
  const tags = db.prepare(
    "SELECT first,last,type FROM labels WHERE doc=? ORDER BY first",
  );
  return db
    .prepare("SELECT * FROM documents ORDER BY id")
    .all()
    .map((d) => ({
      name: d.name,
      text: d.body,
      spans: tags
        .all(d.id)
        .map((t) => ({ from: t.first, to: t.last, type: t.type })),
    }));
}
