"""Evaluation API. Runs on 127.0.0.1 only; server.js adds the login check."""
import io
import os
import tempfile
import zipfile

from fastapi import FastAPI, File, HTTPException, UploadFile

from modules.evaluator import ALLOWED, evaluate, parse_key, read_document

MB = 1024 * 1024
MAX_STUDENTS = 60

app = FastAPI(title="Answer Script Evaluation")


def _save(folder, label, filename, data, limit):
    if len(data) > limit:
        raise ValueError(f"{filename} is larger than {limit // MB} MB")
    # Only the extension of the uploaded name is used for the path on disk.
    path = os.path.join(folder, label + os.path.splitext(filename)[1].lower())
    with open(path, "wb") as handle:
        handle.write(data)
    return path


def _students(filename, data):
    """Yield (file name, bytes) for one upload, opening ZIPs in memory."""
    if not filename.lower().endswith(".zip"):
        yield filename, data
        return
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        items = [i for i in archive.infolist()
                 if not i.is_dir() and i.filename.lower().endswith(ALLOWED)
                 and not os.path.basename(i.filename).startswith(".")
                 and "__MACOSX" not in i.filename]
        if not items:
            raise ValueError("The ZIP has no PDF, DOCX or image files")
        if len(items) > MAX_STUDENTS:
            raise ValueError(f"At most {MAX_STUDENTS} students per ZIP")
        if sum(i.file_size for i in items) > 200 * MB:
            raise ValueError("The ZIP is too large once unpacked")
        for item in items:
            yield os.path.basename(item.filename), archive.read(item)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/evaluate")
def evaluate_scripts(answer_key: UploadFile = File(...),
                     question_paper: UploadFile = File(...),
                     student_papers: UploadFile = File(...)):
    try:
        with tempfile.TemporaryDirectory() as folder:
            key_path = _save(folder, "key", answer_key.filename, answer_key.file.read(), 10 * MB)
            paper_path = _save(folder, "paper", question_paper.filename,
                               question_paper.file.read(), 10 * MB)
            key, marks, note = parse_key(read_document(key_path), read_document(paper_path))
            data = student_papers.file.read()
            if len(data) > 50 * MB:
                raise ValueError("Student papers are larger than 50 MB")
            results = []
            for index, (name, content) in enumerate(_students(student_papers.filename, data)):
                student = os.path.splitext(name)[0].replace("_", " ").replace("-", " ")
                try:
                    path = _save(folder, f"student{index}", name, content, 50 * MB)
                    results.append({"student": student, **evaluate(read_document(path), key, marks)})
                except Exception as error:  # one bad script must not stop the batch
                    message = str(error) if isinstance(error, ValueError) else "Could not read this file"
                    results.append({"student": student, "status": "Failed",
                                    "error": message, "questions": []})
            return {"note": note, "results": results}
    except (ValueError, zipfile.BadZipFile) as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read the answer key or question paper")
