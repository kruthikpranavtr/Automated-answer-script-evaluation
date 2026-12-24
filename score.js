// Splits answers by question number and compares them with the answer key.
// The same rules as modules/question_parser.py, semantic_similarity.py and evaluator.py.
(function (root) {
'use strict';

// "1.", "1)", "Q1.", "Q 1:", "Question 1 -", "Ans 1."
const START = /^\s*(?:(?:q(?:uestion)?|ans(?:wer)?)\s*[.\-:]?\s*(\d{1,2})\s*[.):\-]?|(\d{1,2})\s*[.):](?!\d))\s*/i;
const MARKS = /[([]\s*(\d{1,3})\s*(?:marks?|m)?\s*[)\]]\s*$|\b(\d{1,3})\s*(?:marks?|m)\s*$/gim;
const FULL_MARKS_AT = 0.8; // this much similarity or more earns full marks
const STOP = new Set(`a about above across after afterwards again against all almost alone along already also although always am among amongst amoungst amount an and another any anyhow anyone anything anyway anywhere are around as at back be became because become becomes becoming been before beforehand behind being below beside besides between beyond bill both bottom but by call can cannot cant co con could couldnt cry de describe detail do done down due during each eg eight either eleven else elsewhere empty enough etc even ever every everyone everything everywhere except few fifteen fifty fill find fire first five for former formerly forty found four from front full further get give go had has hasnt have he hence her here hereafter hereby herein hereupon hers herself him himself his how however hundred i ie if in inc indeed interest into is it its itself keep last latter latterly least less ltd made many may me meanwhile might mill mine more moreover most mostly move much must my myself name namely neither never nevertheless next nine no nobody none noone nor not nothing now nowhere of off often on once one only onto or other others otherwise our ours ourselves out over own part per perhaps please put rather re same see seem seemed seeming seems serious several she should show side since sincere six sixty so some somehow someone something sometime sometimes somewhere still such system take ten than that the their them themselves then thence there thereafter thereby therefore therein thereupon these they thick thin third this those though three through throughout thru thus to together too top toward towards twelve twenty two un under until up upon us very via was we well were what whatever when whence whenever where whereafter whereas whereby wherein whereupon wherever whether which while whither who whoever whole whom whose why will with within without would yet you your yours yourself yourselves`.split(' '));

/** { 1: 'text', 2: 'text' } from the text of one paper */
function splitAnswers(text) {
  const answers = {};
  let current = null;
  for (let line of text.split(/\r\n|[\n\r\v\f\u2028\u2029]/)) {
    const match = START.exec(line);
    if (match) {
      current = Number(match[1] || match[2]);
      answers[current] ||= [];
      line = line.slice(match[0].length);
    }
    if (current !== null && line.trim()) answers[current].push(line.trim());
  }
  return Object.fromEntries(Object.entries(answers).map(([number, lines]) => [number, lines.join('\n')]));
}

/** The maximum mark of each question, from the question paper */
function questionMarks(text) {
  const found = {};
  for (const [number, body] of Object.entries(splitAnswers(text))) {
    const last = [...body.matchAll(MARKS)].at(-1);
    if (last) found[number] = Number(last[1] || last[2]);
  }
  return found;
}

/** Words that count: no small common words, and "networks" is the same as "network" */
function wordsOf(text) {
  return (text.toLowerCase().match(/[\p{L}\p{M}\p{N}_]{2,}/gu) || [])
    .filter((w) => !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

const countOf = (words) => words.reduce((map, w) => map.set(w, (map.get(w) || 0) + 1), new Map());

/** 0 to 1: half TF-IDF cosine, half how many of the key's words the answer has */
function similarity(student, key) {
  const a = countOf(wordsOf(student));
  const b = countOf(wordsOf(key));
  if (!a.size || !b.size) return 0;
  const weight = (counts, other, word) => counts.get(word) * (Math.log(3 / (1 + (counts.has(word) ? 1 : 0) + (other.has(word) ? 1 : 0))) + 1);
  let dot = 0, sumA = 0, sumB = 0, shared = 0;
  for (const word of a.keys()) sumA += weight(a, b, word) ** 2;
  for (const word of b.keys()) {
    const w = weight(b, a, word);
    sumB += w ** 2;
    if (a.has(word)) { shared += 1; dot += w * weight(a, b, word); }
  }
  return Math.min(1, (dot / Math.sqrt(sumA * sumB) + shared / b.size) / 2);
}

/** Key words that the answer does not have, in the order of the key */
function missingWords(student, key) {
  const has = new Set(wordsOf(student));
  return [...new Set(wordsOf(key))].filter((w) => !has.has(w));
}

/** { key, marks, note }. Without marks in the question paper, 100 marks are split equally. */
function parseKey(keyText, paperText, defaultTotal = 100) {
  const key = splitAnswers(keyText);
  const numbers = Object.keys(key);
  if (!numbers.length) throw new Error('No numbered answers found in the answer key. Number them 1. 2. 3.');
  const marks = questionMarks(paperText);
  if (numbers.every((n) => marks[n])) return { key, marks: Object.fromEntries(numbers.map((n) => [n, marks[n]])), note: '' };
  return {
    key,
    marks: Object.fromEntries(numbers.map((n) => [n, defaultTotal / numbers.length])),
    note: `Marks for every question were not found in the question paper, so ${defaultTotal} marks were split equally.`,
  };
}

const roundHalf = (x) => { // to the nearest half mark
  const twice = x * 2;
  const low = Math.floor(twice);
  const rest = twice - low;
  return (rest > 0.5 || (rest === 0.5 && low % 2) ? low + 1 : low) / 2;
};

function scoreAnswer(answer, expected, max) {
  const match = similarity(answer, expected);
  return { match, awarded: Math.min(max, roundHalf(Math.min(1, match / FULL_MARKS_AT) * max)) };
}

function evaluate(studentText, key, marks) {
  const answers = splitAnswers(studentText);
  return Object.keys(key).map((number) => {
    const answer = answers[number] || '';
    return { number: Number(number), max: marks[number], expected: key[number], answer, ...scoreAnswer(answer, key[number], marks[number]) };
  });
}

const api = { splitAnswers, questionMarks, similarity, missingWords, parseKey, scoreAnswer, evaluate };
if (typeof module !== 'undefined') module.exports = api;
else root.Score = api;
})(this);
