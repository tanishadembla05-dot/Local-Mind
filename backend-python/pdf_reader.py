import fitz  # PyMuPDF
from pdf2image import convert_from_path
import pytesseract

# UPDATE THESE PATHS TO WHERE YOU INSTALLED TESSERACT AND POPPLER
pytesseract.pytesseract.tesseract_cmd = r'E:\Tesseract-OCR\tesseract.exe'
poppler_path = r'E:\poppler\Library\bin'

def read_scanned_pdf(pdf_path):
    print("Converting PDF to images...")
    # Convert PDF pages to images
    images = convert_from_path(pdf_path, poppler_path=poppler_path)
    
    full_text = ""
    print(f"Reading {len(images)} pages with OCR...")
    
    for i, image in enumerate(images):
        print(f"Processing page {i+1}...")
        # Use Tesseract to extract text
        text = pytesseract.image_to_string(image)
        full_text += text
        
    return full_text

# Run the process
pdf_file = "test.pdf"
try:
    text = read_scanned_pdf(pdf_file)
    print("\n--- EXTRACTED TEXT PREVIEW ---")
    print(text[:500]) # Print first 500 characters
except Exception as e:
    print(f"Error: {e}")