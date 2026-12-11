"""Konversi yang berjalan di proses terpisah supaya bisa dihentikan bila terlalu lama.

Pemakaian: python -m workers <jenis> <input> <output>
"""
import sys


def pdf_to_word(src: str, dst: str) -> None:
    from pdf2docx import Converter

    cv = Converter(src)
    try:
        cv.convert(dst, multi_processing=False)
    finally:
        cv.close()


def pdf_to_excel(src: str, dst: str) -> None:
    import pdfplumber
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    wb.remove(wb.active)
    found_table = False
    with pdfplumber.open(src) as pdf:
        for i, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables()
            ws = wb.create_sheet(f"Hal {i}")
            row = 1
            if tables:
                found_table = True
                for t_index, table in enumerate(tables, start=1):
                    if len(tables) > 1:
                        ws.cell(row=row, column=1, value=f"Tabel {t_index}").font = Font(bold=True)
                        row += 1
                    for r in table:
                        for c, value in enumerate(r, start=1):
                            ws.cell(row=row, column=c, value=(value or "").strip() or None)
                        row += 1
                    row += 1
            else:
                # tidak ada tabel: simpan teks per baris supaya tetap berguna
                for line in (page.extract_text() or "").splitlines():
                    ws.cell(row=row, column=1, value=line)
                    row += 1
            for col in ws.columns:
                width = max((len(str(c.value)) for c in col if c.value), default=8)
                ws.column_dimensions[col[0].column_letter].width = min(60, max(10, width + 2))
    if not wb.sheetnames:
        wb.create_sheet("Kosong")
    wb.properties.description = "tables" if found_table else "text-only"
    wb.save(dst)


def pdf_to_ppt(src: str, dst: str) -> None:
    import io

    import pymupdf as fitz
    from pptx import Presentation
    from pptx.util import Emu

    doc = fitz.open(src)
    prs = Presentation()
    first = doc[0].rect
    # ukuran slide mengikuti halaman pertama (1 pt = 12700 EMU)
    prs.slide_width = Emu(int(first.width * 12700))
    prs.slide_height = Emu(int(first.height * 12700))
    blank = prs.slide_layouts[6]
    for page in doc:
        pix = page.get_pixmap(dpi=150, alpha=False)
        slide = prs.slides.add_slide(blank)
        img = io.BytesIO(pix.tobytes("png"))
        r = page.rect
        scale = min(prs.slide_width / (r.width * 12700), prs.slide_height / (r.height * 12700))
        w = int(r.width * 12700 * scale)
        h = int(r.height * 12700 * scale)
        slide.shapes.add_picture(img, (prs.slide_width - w) // 2, (prs.slide_height - h) // 2, w, h)
    prs.save(dst)


JOBS = {"pdf-to-word": pdf_to_word, "pdf-to-excel": pdf_to_excel, "pdf-to-ppt": pdf_to_ppt}

if __name__ == "__main__":
    kind, src, dst = sys.argv[1:4]
    JOBS[kind](src, dst)
