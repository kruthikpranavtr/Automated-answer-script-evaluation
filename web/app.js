/* global Score, Reader */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const form = $('#form');
const inputs = ['key', 'paper', 'students'].map((name) => form.elements[name]);
const status = $('#status');
let results = []; // { student, questions } or { student, error }
let open = 0;
let saved = true; // false while there are marks that are not downloaded

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children); // text only: names and answers come from files
  return node;
}

function say(text, isError = false) {
  status.textContent = text;
  status.className = isError ? 'error' : '';
}

// --- FILES ---
function showFiles(input) {
  const slot = input.closest('.slot');
  const { files } = input;
  slot.classList.toggle('filled', files.length > 0);
  $('.name', slot).textContent = !files.length ? (input.multiple ? 'Choose files' : 'Choose a file') : files.length === 1 ? files[0].name : `${files.length} files`;
}

function setFiles(input, files) {
  const list = new DataTransfer();
  files.forEach((f) => list.items.add(f));
  input.files = list.files;
  showFiles(input);
}

for (const input of inputs) {
  const slot = input.closest('.slot');
  input.addEventListener('change', () => showFiles(input));
  for (const type of ['dragenter', 'dragover']) slot.addEventListener(type, (e) => { e.preventDefault(); slot.classList.add('over'); });
  for (const type of ['dragleave', 'drop']) slot.addEventListener(type, () => slot.classList.remove('over'));
  slot.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = [...e.dataTransfer.files];
    if (files.length) setFiles(input, input.multiple ? files : files.slice(0, 1));
  });
}
// A file dropped beside a box must not replace the page
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => e.preventDefault());

$('#sample').onclick = async () => {
  if (!mayReplace()) return;
  setBusy(true);
  say('Loading the sample papers');
  try {
    const files = await Promise.all(['answer-key.pdf', 'question-paper.pdf', 'student-papers.zip'].map(async (name) => {
      const response = await fetch(`sample/${name}`);
      if (!response.ok) throw new Error('The sample papers could not be loaded. Check your connection.');
      return new File([await response.blob()], name);
    }));
    files.forEach((file, i) => setFiles(inputs[i], [file]));
    await evaluate();
  } catch (error) {
    say(error.message, true);
  }
  setBusy(false);
};

form.onsubmit = async (event) => {
  event.preventDefault();
  const names = ['the answer key', 'the question paper', 'the student papers'];
  const missing = names.filter((_, i) => !inputs[i].files.length);
  if (missing.length) {
    say(`Add ${missing.join(' and ')} first.`, true);
    inputs.find((i) => !i.files.length).focus();
    return;
  }
  if (!mayReplace()) return;
  setBusy(true);
  try {
    await evaluate();
  } catch (error) {
    say(error.message, true);
  }
  setBusy(false);
};

const mayReplace = () => saved || confirm('The marks on this page are not downloaded yet. Replace them?');

function setBusy(on) {
  form.setAttribute('aria-busy', on);
  form.querySelectorAll('button, input, select').forEach((x) => { x.disabled = on; });
}

// --- EVALUATION ---
async function evaluate() {
  const [keyFile] = inputs[0].files;
  const [paperFile] = inputs[1].files;
  const language = $('#language').value;
  Reader.setProgress((text) => say(`${text}…`));
  Reader.checkSize(keyFile, 10);
  Reader.checkSize(paperFile, 10);
  const uploads = [...inputs[2].files];
  uploads.forEach((f) => Reader.checkSize(f, 50));

  const about = (file, what) => (error) => { throw new Error(`${what} (${file.name}): ${error.message}`); };
  const keyText = await Reader.readText(keyFile, language).catch(about(keyFile, 'Answer key'));
  const paperText = await Reader.readText(paperFile, language).catch(about(paperFile, 'Question paper'));
  const { key, marks, note } = Score.parseKey(keyText, paperText);
  const papers = await Reader.studentFiles(uploads);

  const list = [];
  for (const [i, file] of papers.entries()) {
    const student = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    Reader.setProgress((text) => say(`Student ${i + 1} of ${papers.length}. ${text}…`));
    try {
      const text = await Reader.readText(file, language);
      if (!text.trim()) throw new Error('No text was found in this file');
      list.push({ student, questions: Score.evaluate(text, key, marks) });
    } catch (error) { // one bad file must not stop the others
      list.push({ student, error: error.message });
    }
  }
  results = list;
  saved = false;
  open = Math.max(0, results.findIndex((r) => !r.error));
  $('#note').textContent = `${note} These marks are suggestions. Read the answers and change the marks where needed.`.trim();
  $('#results').hidden = false;
  drawStudents();
  drawPaper();
  const failed = list.filter((r) => r.error).length;
  say(`${list.length - failed} of ${list.length} papers evaluated.`);
  $('#results h2').focus({ preventScroll: true });
  $('#results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// --- RESULTS ---
const show = (n) => String(Math.round(n * 10) / 10);
const total = (r) => r.questions.reduce((sum, q) => sum + q.awarded, 0);
const maximum = (r) => r.questions.reduce((sum, q) => sum + q.max, 0);

function statusOf(r) {
  if (r.error) return `Not read: ${r.error}`;
  const empty = r.questions.filter((q) => !q.answer.trim()).map((q) => q.number);
  return empty.length ? `No answer found for question ${empty.join(', ')}` : 'All questions answered';
}

function drawStudents() {
  $('#students').replaceChildren(...results.map((r, i) => {
    const button = el('button', { type: 'button', onclick: () => { open = i; drawStudents(); drawPaper(); $('#paper h3').focus(); } },
      el('span', { textContent: r.student }), el('b', { textContent: r.error ? '' : `${show(total(r))} / ${show(maximum(r))}` }), el('small', { textContent: statusOf(r) }));
    if (i === open) button.setAttribute('aria-current', 'true');
    return el('li', {}, button);
  }));
}

function drawPaper() {
  const r = results[open];
  const title = el('h3', { textContent: r.student, tabIndex: -1 });
  title.style.outline = 'none';
  if (r.error) {
    $('#paper').replaceChildren(title, el('p', { textContent: `${r.error}. Save it as a PDF or a clear photo and evaluate again.` }));
    return;
  }
  $('#paper').replaceChildren(title, ...r.questions.map((q) => questionBox(q)));
}

function questionBox(q) {
  const fill = el('i');
  const match = el('span');
  const missing = el('p', { className: 'missing' });
  const marks = el('input', { type: 'number', min: 0, max: q.max, step: 0.5, value: show(q.awarded) });
  marks.setAttribute('aria-label', `Marks for question ${q.number}, out of ${show(q.max)}`);
  const box = el('textarea', { value: q.answer, id: `answer-${q.number}` });

  const update = () => {
    const percent = Math.round(q.match * 100);
    fill.style.width = `${percent}%`;
    match.textContent = `${percent}% like the key`;
    const words = Score.missingWords(q.answer, q.expected);
    missing.textContent = words.length ? `Words of the key that are not in the answer: ${words.slice(0, 14).join(', ')}${words.length > 14 ? '…' : ''}` : 'The answer has every word of the key.';
  };
  update();
  marks.onchange = () => {
    q.awarded = Math.min(q.max, Math.max(0, Number(marks.value) || 0));
    marks.value = show(q.awarded);
    changed();
  };
  box.oninput = () => {
    q.answer = box.value;
    Object.assign(q, Score.scoreAnswer(q.answer, q.expected, q.max));
    marks.value = show(q.awarded);
    update();
    changed();
  };
  return el('div', { className: 'question' },
    el('div', { className: 'qhead' }, el('h4', { textContent: `Question ${q.number}` }), el('div', { className: 'bar' }, fill), match, el('label', {}, marks, ` / ${show(q.max)}`)),
    el('div', { className: 'pair' },
      el('div', {}, el('label', { htmlFor: box.id, textContent: 'Student answer, as it was read' }), box),
      el('div', {}, el('h5', { textContent: 'Answer key' }), el('p', { textContent: q.expected }))),
    missing);
}

function changed() {
  saved = false;
  drawStudents();
}

// --- DOWNLOAD ---
$('#csv').onclick = () => {
  const good = results.find((r) => !r.error);
  const numbers = good ? good.questions.map((q) => q.number) : [];
  const rows = [['Student', ...numbers.map((n) => `Question ${n}`), 'Total', 'Maximum', 'Status'],
    ...results.map((r) => [r.student, ...numbers.map((_, i) => (r.error ? '' : show(r.questions[i].awarded))), r.error ? '' : show(total(r)), r.error ? '' : show(maximum(r)), statusOf(r)])];
  // A file name such as "=1+1" must not run as a formula in Excel
  const cell = (v) => `"${String(v).replace(/^(?=[=+@-])/, "'").replaceAll('"', '""')}"`;
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`], { type: 'text/csv' }));
  el('a', { href: url, download: 'marks.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  saved = true;
};

addEventListener('beforeunload', (e) => { if (!saved) e.preventDefault(); });
