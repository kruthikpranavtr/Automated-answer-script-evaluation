"""Split OCR text into {question number: text}."""
import re

# "1.", "1)", "Q1.", "Q 1:", "Question 1 -", "Ans 1."
START = re.compile(
    r"^\s*(?:(?:q(?:uestion)?|ans(?:wer)?)\s*[.\-:]?\s*(\d{1,2})\s*[.):\-]?|(\d{1,2})\s*[.):](?!\d))\s*",
    re.IGNORECASE)
MARKS = re.compile(
    r"[\(\[]\s*(\d{1,3})\s*(?:marks?|m)?\s*[\)\]]\s*$|\b(\d{1,3})\s*(?:marks?|m)\s*$",
    re.IGNORECASE | re.MULTILINE)


def split_answers(text):
    answers, current = {}, None
    for line in text.splitlines():
        match = START.match(line)
        if match:
            current = int(match.group(1) or match.group(2))
            answers.setdefault(current, [])
            line = line[match.end():]
        if current is not None and line.strip():
            answers[current].append(line.strip())
    return {number: "\n".join(lines) for number, lines in sorted(answers.items())}


def question_marks(text):
    """Read the maximum mark of each question from the question paper."""
    found = {}
    for number, body in split_answers(text).items():
        hits = MARKS.findall(body)
        if hits:
            found[number] = int(hits[-1][0] or hits[-1][1])
    return found
