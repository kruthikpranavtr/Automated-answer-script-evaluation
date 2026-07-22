from transformers import TrOCRProcessor, VisionEncoderDecoderModel

print("Downloading processor...")
processor = TrOCRProcessor.from_pretrained("microsoft/trocr-base-handwritten")

print("Downloading model...")
model = VisionEncoderDecoderModel.from_pretrained("microsoft/trocr-base-handwritten")

print("Success!")