# Automated Answer Script Evaluation

Staff log in, upload an answer key, a question paper and student answer papers (PDF, DOCX, image or ZIP), and get suggested marks per question. Always verify the marks before using them.

**Try it in the browser:** https://kruthikpranavtr.github.io/Automated-answer-script-evaluation/ (nothing to install, the papers stay on your device).

The browser version is in `web/`. It uses the same rules for splitting answers and giving marks. The version below has staff login and runs on your own computer.

```bash
cd web && npm ci && npm test && npm run build   # the page is in web/dist
```

## Setup (Windows)
You need Node.js, Python 3.10+, MongoDB running locally, and [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki).

```powershell
npm install
pip install -r requirements.txt
$env:TESSERACT_CMD = "C:\Program Files\Tesseract-OCR\tesseract.exe"
```

## Run (two terminals)
```powershell
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```
```powershell
npm start
```
Open http://localhost:3000, create a staff account and log in.

## Document format
- Number the answers `1.` `2.` `3.` (or `Q1`, `Ans 1`) in the key and in student papers.
- Write marks in the question paper like `(5 marks)` or `[5]`. Otherwise 100 marks are split equally.

## Limits
- Default OCR (Tesseract) suits typed or very neat text. For handwriting, install `torch transformers` and set `OCR_ENGINE=trocr` (not tested yet).
- Default scoring compares words, not meaning, so a correct answer in different words can score low. Install `sentence-transformers` and set `SIMILARITY_MODEL=all-MiniLM-L6-v2` to compare meaning (not tested yet).
- A similarity of 80% or more earns full marks (`FULL_MARKS_AT` in `modules/evaluator.py`).
