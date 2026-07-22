from modules.ocr import extract_text
import os

images = []

for file in sorted(os.listdir("processed")):
    if file.endswith(".png"):
        images.append(os.path.join("processed", file))

text = extract_text(images)

print("\n===== OCR RESULT =====\n")
print(text)