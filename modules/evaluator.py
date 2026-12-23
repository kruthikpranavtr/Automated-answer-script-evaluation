"""Read documents and turn similarity into marks."""
import os
import tempfile

from .image_processor import preprocess_images
from .ocr import extract_text
from .pdf_processor import pdf_to_images
from .question_parser import question_marks, split_answers
from .semantic_similarity import calculate_similarity

# A similarity this high or above earns full marks.
FULL_MARKS_AT = 0.8
ALLOWED = (".pdf", ".docx", ".png", ".jpg", ".jpeg")


def read_document(path):
    """Text of a PDF, DOCX or image. Typed PDFs are read directly, scans go to OCR."""
    ext = os.path.splitext(path)[1].lower()
    if ext not in ALLOWED:
        raise ValueError(f"Unsupported file type: {ext or 'none'}")
    if ext == ".docx":
        import docx
        return "\n".join(p.text for p in docx.Document(path).paragraphs)
    with tempfile.TemporaryDirectory() as work:
        if ext == ".pdf":
            import fitz
            with fitz.open(path) as doc:
                typed = "\n".join(page.get_text() for page in doc)
                pages = len(doc)
            if len(typed.strip()) > 40 * pages:
                return typed
            images = pdf_to_images(path, os.path.join(work, "pages"))
        else:
            images = [path]
        return extract_text(preprocess_images(images, os.path.join(work, "clean")))


def parse_key(key_text, paper_text, default_total=100):
    """Return (answers by question, max marks by question, note)."""
    key = split_answers(key_text)
    if not key:
        raise ValueError("No numbered answers found in the answer key (use 1. 2. 3. ...)")
    marks = question_marks(paper_text)
    if all(n in marks for n in key):
        return key, {n: marks[n] for n in key}, ""
    each = default_total / len(key)
    note = (f"Marks per question were not found in the question paper, "
            f"so {default_total} marks were split equally.")
    return key, {n: each for n in key}, note


def evaluate(student_text, key, marks):
    answers = split_answers(student_text)
    questions = []
    for number, expected in key.items():
        answer = answers.get(number, "")
        similarity = calculate_similarity(answer, expected)
        awarded = round(min(1.0, similarity / FULL_MARKS_AT) * marks[number] * 2) / 2
        questions.append({"question": number, "max": round(marks[number], 1),
                          "awarded": awarded, "similarity": round(similarity, 2),
                          "answer": answer, "expected": expected})
    total = sum(q["awarded"] for q in questions)
    maximum = sum(marks.values())
    missing = sum(1 for q in questions if not q["answer"])
    return {"total": round(total, 1), "max": round(maximum, 1),
            "status": "Needs review" if missing else "Evaluated", "questions": questions}
