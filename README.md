# Odia Clinical NER

[![Odia Clinical NER website preview](static/project-preview.png)](https://odia-clinical-ner.vercel.app/)

A college research project on named entity recognition in Odia clinical text.

[Live annotation lab](https://odia-clinical-ner.vercel.app/)

The annotation lab supports manual span edits, exact dictionary matching, BIO and JSON file import, undo and redo, BIO export and JSON export. JSON character offsets are JavaScript UTF-16 offsets with an exclusive end. BIO imports expect a single token and tag on each nonempty line with punctuation split into separate tokens. Use Save document to store notes and labels, My documents to reopen or delete a note, and Export for a portable copy. Unsaved drafts stay on the device.

The editor uses a compact averaged perceptron for BIO sequence tagging with word, neighboring token, transition and affix features. Vocabulary matches take precedence on overlap. Run `node scripts/train.mjs` to regenerate the weights from 720 synthetic training examples and three sample notes. The model runs on the device. It has no validated clinical accuracy. Always inspect the suggestions and use fictional text only. The historical research scores below do not describe this model.

The team report from June 2025 describes 6,980 sentences and 87,517 tokens, seven entity types plus Outside, and the strongest reported scores for XLM-RoBERTa-large (0.93 precision, 0.85 recall and 0.89 F1).

The file `src/results.json` contains the saved training table, token report and label counts from the separately supplied MuRIL notebook. The notebook split was 5,508 / 689 / 689 sentences for training, validation and test. Its peak validation F1 was 0.927713. The test classification report records token accuracy 0.9155 and weighted token F1 0.9131 including the outside tag. These are different measures. The source files do not explain the different corpus counts.


## Visitor storage

Open the site in a regular or private browser window. No account is required. This is a public testing environment for fictional data. Anyone with access to the same browser profile can reopen its workspace. Clearing cookies or using another device starts a separate workspace.

A same-origin Vercel Function handles the workspace API. It issues a random, secure HttpOnly cookie and uses its digest to locate a visitor-specific SQLite database in private Vercel Blob storage. The server validates every snapshot, writes a fresh database in a transaction, and uses ETags to reject stale updates. Temporary files are removed after each request. The application does not accept uploaded SQLite files. Each workspace has a 750 KB request limit and a 30-day expiration from the last save. Blob expiration runs daily, so physical removal can be later. Use only test data. This design is for small independent workspaces.

## Development

Use Node.js 24, run `npm ci`, then `node --test tests/*.test.mjs` and `npm run build`. Tests use an isolated in-memory object store and real SQLite files. For hosted storage connect a separate private Vercel Blob store to this project. Keep `BLOB_READ_WRITE_TOKEN` on the server. Use a dedicated store for development.

The build produces a standalone Vercel deployment in `dist/`, including the Node function under `api/` and its package manifest. Deploy that directory with Node.js 24. A static HTTP server alone cannot run the workspace API.

## MuRIL training notebook

[View the research notebook](research/Odia_Clinical_NER.ipynb). This copy omits saved outputs and the Google Drive mount. The setup cell targets the original Hugging Face API versions. Evaluation calls the installed seqeval package directly to avoid fetching a remote metric script. Supply an authorized UTF-8 `Odia_BIO.txt` in the notebook working directory, with one token and BIO tag per line and blank lines between sentences. The training corpus and model weights are excluded. The original split uses an unseeded shuffle, so new runs can produce different scores. The web app reads a snapshot of the original metrics for comparison.
