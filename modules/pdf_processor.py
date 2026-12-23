"""Turn a PDF into one PNG per page."""
import os
import tempfile

import fitz  # PyMuPDF

MAX_PAGES = 40


def pdf_to_images(pdf_path, out_dir=None, dpi=250):
    out_dir = out_dir or tempfile.mkdtemp(prefix="pages_")
    os.makedirs(out_dir, exist_ok=True)
    stem = os.path.splitext(os.path.basename(pdf_path))[0]
    paths = []
    with fitz.open(pdf_path) as doc:
        if len(doc) > MAX_PAGES:
            raise ValueError(f"{os.path.basename(pdf_path)} has more than {MAX_PAGES} pages")
        for number, page in enumerate(doc, 1):
            path = os.path.join(out_dir, f"{stem}_page{number:02d}.png")
            page.get_pixmap(dpi=dpi).save(path)
            paths.append(path)
    return paths
