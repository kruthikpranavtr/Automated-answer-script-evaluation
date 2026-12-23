"""Clean scanned pages before OCR: grayscale, denoise, deskew."""
import os

import cv2
import numpy as np


def _deskew(gray):
    ink = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    points = cv2.findNonZero(ink)
    if points is None:
        return gray
    angle = cv2.minAreaRect(points)[-1]
    # Bring the angle into (-45, 45]; larger tilts are left alone.
    if angle > 45:
        angle -= 90
    elif angle < -45:
        angle += 90
    if abs(angle) < 0.3 or abs(angle) > 15:
        return gray
    height, width = gray.shape
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    return cv2.warpAffine(gray, matrix, (width, height), flags=cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_REPLICATE)


def preprocess_images(image_paths, out_dir="processed"):
    os.makedirs(out_dir, exist_ok=True)
    results = []
    for path in image_paths:
        gray = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
        if gray is None:
            raise ValueError(f"Cannot read image: {os.path.basename(path)}")
        gray = _deskew(cv2.fastNlMeansDenoising(gray, None, 7))
        target = os.path.join(out_dir, os.path.splitext(os.path.basename(path))[0] + ".png")
        cv2.imwrite(target, gray)
        results.append(target)
    return results
