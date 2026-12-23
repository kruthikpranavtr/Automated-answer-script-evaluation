"""OCR engines.

tesseract (default): good for printed or very neat text.
trocr: microsoft/trocr-base-handwritten, for handwriting. Needs torch and
transformers, and downloads the model on first use. Set OCR_ENGINE=trocr.
"""
import os
from functools import lru_cache

import cv2
import numpy as np
import pytesseract

# On Windows, point this at tesseract.exe if it is not on PATH.
if os.getenv("TESSERACT_CMD"):
    pytesseract.pytesseract.tesseract_cmd = os.getenv("TESSERACT_CMD")


@lru_cache(maxsize=1)
def _trocr():
    from transformers import TrOCRProcessor, VisionEncoderDecoderModel
    name = "microsoft/trocr-base-handwritten"
    return TrOCRProcessor.from_pretrained(name), VisionEncoderDecoderModel.from_pretrained(name)


def _lines(gray):
    """Split a page into text-line crops (TrOCR reads one line at a time)."""
    ink = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    rows = np.where((ink > 0).sum(axis=1) > gray.shape[1] * 0.004)[0]
    if rows.size == 0:
        return []
    groups = np.split(rows, np.where(np.diff(rows) > 3)[0] + 1)
    return [gray[max(g[0] - 6, 0):g[-1] + 7, :] for g in groups if len(g) > 8]


def _read_trocr(path):
    from PIL import Image
    processor, model = _trocr()
    text = []
    for crop in _lines(cv2.imread(path, cv2.IMREAD_GRAYSCALE)):
        pixels = processor(images=Image.fromarray(crop).convert("RGB"),
                           return_tensors="pt").pixel_values
        ids = model.generate(pixels, max_new_tokens=96)
        text.append(processor.batch_decode(ids, skip_special_tokens=True)[0])
    return "\n".join(text)


def extract_text(image_paths):
    engine = os.getenv("OCR_ENGINE", "tesseract").lower()
    pages = []
    for path in image_paths:
        if engine == "trocr":
            pages.append(_read_trocr(path))
        else:
            pages.append(pytesseract.image_to_string(path, config="--psm 6"))
    return "\n".join(pages)
