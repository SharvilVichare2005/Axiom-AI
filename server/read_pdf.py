import gzip
import json
import sys
import tempfile
from pathlib import Path

import pymupdf

model = Path("node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz")
pages = []
scanned = 0
with tempfile.TemporaryDirectory() as folder, pymupdf.open(stream=sys.stdin.buffer.read(), filetype="pdf") as doc:
    if doc.needs_pass:
        sys.exit(2)
    total = 0
    for page in doc:
        text = page.get_text()
        # Also handle a scanned body with a selectable footer or page number.
        if len(text.strip()) < 80 and page.get_images():
            scanned += 1
            if scanned > 30 or page.rect.get_area() > 2000000:
                sys.exit(3)
            if scanned == 1:
                Path(folder, "eng.traineddata").write_bytes(gzip.decompress(model.read_bytes()))
            ocr = page.get_textpage_ocr(language="eng", dpi=200, full=True, tessdata=folder)
            recognized = page.get_text(textpage=ocr)
            if len(recognized.strip()) > len(text.strip()):
                text = recognized
        total += len(text)
        if total > 2000000:
            sys.exit(4)
        pages.append(text)
    print(json.dumps({"text": "\n\n".join(pages), "scanned": scanned}, ensure_ascii=True))
