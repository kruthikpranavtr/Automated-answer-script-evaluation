// Copies the page and the libraries it needs into dist/
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, 'dist');
const from = (p) => path.join(__dirname, p);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });
for (const f of ['index.html', 'style.css', 'score.js', 'read.js', 'app.js', 'sample', 'inter.woff2']) fs.cpSync(from(f), path.join(out, f), { recursive: true });
const vendor = [
  'pdfjs-dist/legacy/build/pdf.min.mjs', 'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  'jszip/dist/jszip.min.js', 'mammoth/mammoth.browser.min.js',
  'tesseract.js/dist/tesseract.min.js', 'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', '@tesseract.js-data/tam/4.0.0_best_int/tam.traineddata.gz',
];
for (const f of vendor) fs.copyFileSync(from(`node_modules/${f}`), path.join(out, 'vendor', path.basename(f)));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
