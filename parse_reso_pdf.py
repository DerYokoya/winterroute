"""Parse the official Ville de Montréal RÉSO map PDF into overlay-editable data.

Extracts vector line segments (corridors) and text labels (station/mall names)
from each PDF page using PyMuPDF. Outputs raw page-space coordinates plus
extracted text — georeferencing (page space -> WGS84) is a separate manual
step that needs 3+ known anchor points (e.g., metro station entrances).

Usage:
    python parse_reso_pdf.py path/to/reso_map.pdf
"""

import json
import sys
from pathlib import Path

import fitz


def extract_page(page, page_num):
    """Extract drawings and text labels from a single PDF page."""
    drawings = []
    for d in page.get_drawings():
        for item in d["items"]:
            if item[0] == "l":  # line
                p1, p2 = item[1], item[2]
                drawings.append({
                    "type": "line",
                    "p1": [round(p1.x, 2), round(p1.y, 2)],
                    "p2": [round(p2.x, 2), round(p2.y, 2)],
                })
            elif item[0] == "re":  # rectangle
                r = item[1]
                drawings.append({
                    "type": "rect",
                    "rect": [round(r.x0, 2), round(r.y0, 2),
                             round(r.x1, 2), round(r.y1, 2)],
                })
            elif item[0] == "qu":  # quad
                drawings.append({
                    "type": "quad",
                    "points": [[round(p.x, 2), round(p.y, 2)] for p in item[1]],
                })
            elif item[0] == "c":  # curve
                drawings.append({
                    "type": "curve",
                    "p1": [round(item[1].x, 2), round(item[1].y, 2)],
                    "p2": [round(item[2].x, 2), round(item[2].y, 2)],
                    "p3": [round(item[3].x, 2), round(item[3].y, 2)],
                    "p4": [round(item[4].x, 2), round(item[4].y, 2)],
                })

    # Extract text spans with positions (for station/mall labels).
    labels = []
    text_dict = page.get_text("dict")
    for block in text_dict.get("blocks", []):
        if block.get("type") != 0:
            continue
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                txt = span["text"].strip()
                if txt:
                    bbox = span["bbox"]
                    labels.append({
                        "text": txt,
                        "x": round((bbox[0] + bbox[2]) / 2, 2),
                        "y": round((bbox[1] + bbox[3]) / 2, 2),
                        "font": span.get("font", ""),
                        "size": round(span.get("size", 0), 1),
                    })

    return {
        "page": page_num + 1,
        "page_width": round(page.rect.width, 2),
        "page_height": round(page.rect.height, 2),
        "drawings": drawings,
        "labels": labels,
    }


def main(pdf_path):
    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        print(f"PDF not found: {pdf_path}")
        sys.exit(1)

    doc = fitz.open(pdf_path)
    pages = [extract_page(page, i) for i, page in enumerate(doc)]
    doc.close()

    total_drawings = sum(len(p["drawings"]) for p in pages)
    total_labels = sum(len(p["labels"]) for p in pages)
    print(f"Parsed {len(pages)} page(s): {total_drawings} drawings, {total_labels} text labels")

    out_path = pdf_path.with_suffix(".parsed.json")
    out_path.write_text(json.dumps({"pages": pages}, indent=2))
    print(f"Saved to {out_path}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python parse_reso_pdf.py <path-to-pdf>")
        sys.exit(1)
    main(sys.argv[1])
