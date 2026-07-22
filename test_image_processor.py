from modules.image_processor import preprocess_images
import os

# Read all PNG images from the images folder
image_files = []

for file in os.listdir("images"):
    if file.endswith(".png"):
        image_files.append(os.path.join("images", file))

processed = preprocess_images(image_files)

print("Processed Images:")

for img in processed:
    print(img)