/* global JSZip, mammoth, Tesseract */
// Gets the text out of a PDF, Word file or photo, inside this browser.
(function () {
'use strict';

const TYPES = /\.(pdf|docx|png|jpe?g)$/i;
const MB = 1024 * 1024;
const MAX_PAGES = 40;
const MAX_STUDENTS = 60;
const base = new URL('vendor/', document.baseURI).href;

let pdfjs = null;
let ocr = null; // { language, worker }
let onProgress = () => {};

async function loadPdf() {
  if (!pdfjs) {
    pdfjs = await import(`${base}pdf.min.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
  }
  return pdfjs;
}

async function ocrWorker(language) {
  if (ocr?.language === language) return ocr.worker;
  await ocr?.worker.terminate();
  ocr = null;
  onProgress('Loading the text reader (only the first time)');
  const worker = await Tesseract.createWorker(language.split('+'), 1, {
    workerPath: `${base}worker.min.js`, corePath: base, langPath: base, workerBlobURL: false,
  });
  await worker.setParameters({ tessedit_pageseg_mode: '6' }); // one block of text, top to bottom
  ocr = { language, worker };
  return worker;
}

async function readImage(image, language, name) {
  const worker = await ocrWorker(language);
  onProgress(`Reading ${name}`);
  return (await worker.recognize(image)).data.text;
}

async function readPdf(file, language) {
  const { getDocument } = await loadPdf();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    throw new Error(error.name === 'PasswordException' ? 'This PDF has a password' : 'This PDF cannot be opened');
  }
  try {
    if (doc.numPages > MAX_PAGES) throw new Error(`More than ${MAX_PAGES} pages`);
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      pages.push(items.map((item) => item.str + (item.hasEOL ? '\n' : '')).join(''));
    }
    const typed = pages.join('\n');
    if (typed.trim().length > 40 * doc.numPages) return typed;

    const scans = [];
    for (let i = 1; i <= doc.numPages; i++) { // a scan: draw each page and read the picture
      const page = await doc.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(250 / 72, 3500 / Math.max(size.width, size.height)) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport, background: '#fff' }).promise;
      scans.push(await readImage(canvas, language, `${file.name}, page ${i} of ${doc.numPages}`));
      canvas.width = 0; // gives the memory back on phones
    }
    return scans.join('\n');
  } finally {
    task.destroy();
  }
}

// Phone photos are large; a smaller grey copy is read faster and as well
async function readPhoto(file, language) {
  let photo;
  try {
    photo = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (_e) {
    throw new Error('This picture cannot be opened');
  }
  const scale = Math.min(1, 3000 / Math.max(photo.width, photo.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  const pen = canvas.getContext('2d');
  pen.filter = 'grayscale(1)';
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return readImage(canvas, language, file.name);
}

async function readText(file, language) {
  if (!TYPES.test(file.name)) throw new Error('Use a PDF, Word (.docx), PNG or JPG file');
  onProgress(`Reading ${file.name}`);
  if (/\.pdf$/i.test(file.name)) return readPdf(file, language);
  if (/\.docx$/i.test(file.name)) {
    try {
      return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    } catch (_e) {
      throw new Error('This Word file cannot be opened');
    }
  }
  return readPhoto(file, language);
}

/** Student papers: single files, and the files inside ZIPs */
async function studentFiles(files) {
  const papers = [];
  for (const file of files) {
    if (!/\.zip$/i.test(file.name)) { papers.push(file); continue; }
    let zip;
    try {
      zip = await JSZip.loadAsync(file);
    } catch (_e) {
      throw new Error(`${file.name} is not a ZIP file that can be opened`);
    }
    const entries = Object.values(zip.files).filter((e) => !e.dir && TYPES.test(e.name) && !/(^|\/)(\.|__MACOSX)/.test(e.name));
    if (!entries.length) throw new Error(`${file.name} has no PDF, Word or picture files`);
    for (const entry of entries.slice(0, MAX_STUDENTS + 1)) papers.push(new File([await entry.async('blob')], entry.name.split('/').pop()));
  }
  if (papers.length > MAX_STUDENTS) throw new Error(`At most ${MAX_STUDENTS} students at a time`);
  return papers;
}

function checkSize(file, limit) {
  if (file.size > limit * MB) throw new Error(`${file.name} is larger than ${limit} MB`);
}

globalThis.Reader = { readText, studentFiles, checkSize, setProgress: (fn) => { onProgress = fn; } };
})();
