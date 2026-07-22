from modules.pdf_processor import pdf_to_images

pdf_path = "uploads/student1.pdf"

images = pdf_to_images(pdf_path)

print(images)