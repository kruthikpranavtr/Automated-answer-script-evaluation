const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../score.js');

test('answers are split by their number', () => {
  assert.deepEqual(S.splitAnswers('Name\nQ1. one\nmore\n2) two\nAns 3 - three\n4.5 is a number'), { 1: 'one\nmore', 2: 'two', 3: 'three\n4.5 is a number' });
});

test('marks are read from the question paper, or split equally', () => {
  assert.deepEqual(S.questionMarks('1. What is AI? (5 marks)\n2. Why? [10]\n3. How? 4 marks'), { 1: 5, 2: 10, 3: 4 });
  const { marks, note } = S.parseKey('1. a\n2. b', '1. What? (5 marks)\n2. Why?');
  assert.deepEqual(marks, { 1: 50, 2: 50 });
  assert.match(note, /split equally/);
  assert.throws(() => S.parseKey('no numbers', ''), /No numbered answers/);
});

test('similarity gives the same numbers as the Python version', () => {
  // from modules/semantic_similarity.py
  for (const [a, b, value] of CASES) assert.ok(Math.abs(S.similarity(a, b) - value) < 1e-9, `${a} | ${b}`);
  assert.equal(S.similarity('', 'x y'), 0);
  assert.ok(S.similarity('கணினி வலையமைப்பு', 'கணினி வலையமைப்பு') > 0.99);
});

test('marks: full at 80%, half steps, never above the maximum, 0 for a missing answer', () => {
  const [one, two] = S.evaluate('1. A switch joins devices', { 1: 'A switch joins devices', 2: 'A router joins networks' }, { 1: 5, 2: 5 });
  assert.equal(one.awarded, 5);
  assert.equal(two.awarded, 0);
  assert.equal(S.scoreAnswer('switch', 'switch devices network frames', 5).awarded * 2 % 1, 0);
});

const CASES = [
  [
    "AI is the simulation of human intelligence.",
    "Artificial Intelligence is the simulation of human intelligence.",
    0.6925006107035642
  ],
  [
    "Routers connect networks",
    "A router connects different networks and forwards packets.",
    0.5398693357688329
  ],
  [
    "gas class classes",
    "class gas",
    0.8546486333031369
  ],
  [
    "nothing here",
    "TCP handshake SYN ACK",
    0.0
  ]
];
