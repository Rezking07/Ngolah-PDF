"""Test server dengan LibreOffice dan Ghostscript sungguhan."""
import io
import os
import shutil

import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("RATE_LIMIT_PER_10_MIN", "1000")
from app import app  # noqa: E402

client = TestClient(app)
needs_lo = pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice tidak terpasang")
needs_gs = pytest.mark.skipif(not shutil.which("gs"), reason="Ghostscript tidak terpasang")


def make_pdf(pages=2, image=False, password=None) -> bytes:
    doc = fitz.open()
    for i in range(pages):
        page = doc.new_page()
        page.insert_text((72, 72), f"Halaman {i + 1}", fontsize=24)
        if i == 0:
            # tabel sederhana bergaris untuk uji PDF ke Excel
            y = 120
            for r, row in enumerate([["Nama", "Nilai"], ["Ani", "90"], ["Budi", "85"]]):
                for c, val in enumerate(row):
                    rect = fitz.Rect(72 + c * 150, y + r * 25, 222 + c * 150, y + (r + 1) * 25)
                    page.draw_rect(rect, color=(0, 0, 0), width=1)
                    page.insert_text((rect.x0 + 5, rect.y1 - 8), val, fontsize=11)
        if image:
            pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 1200, 1200), 0)
            pix.set_rect(pix.irect, (200, 120, 40))
            for x in range(0, 1200, 7):
                for y in range(0, 1200, 97):
                    pix.set_pixel(x, y, ((x * 3) % 255, (y * 5) % 255, 90))
            page.insert_image(fitz.Rect(72, 250, 500, 700), pixmap=pix)
    kwargs = {}
    if password:
        kwargs = dict(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw=password, owner_pw=password)
    return doc.tobytes(**kwargs)


def make_docx() -> bytes:
    from docx import Document

    d = Document()
    d.add_heading("Surat Lamaran", 1)
    d.add_paragraph("Dengan hormat, saya mengajukan lamaran.")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def post(path, name, data, **fields):
    return client.post(path, files={"file": (name, data)}, data=fields)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["ok"] is True


@needs_lo
def test_word_to_pdf():
    r = post("/convert/office-to-pdf", "Surat Lamaran.docx", make_docx())
    assert r.status_code == 200, r.text
    assert r.content.startswith(b"%PDF")
    assert "Surat%20Lamaran.pdf" in r.headers["content-disposition"]
    text = fitz.open(stream=r.content, filetype="pdf")[0].get_text()
    assert "Surat Lamaran" in text


@needs_lo
def test_excel_and_ppt_to_pdf():
    from openpyxl import Workbook
    from pptx import Presentation

    wb = Workbook()
    wb.active["A1"] = "Anggaran"
    xb = io.BytesIO()
    wb.save(xb)
    r = post("/convert/office-to-pdf", "anggaran.xlsx", xb.getvalue())
    assert r.status_code == 200 and "Anggaran" in fitz.open(stream=r.content, filetype="pdf")[0].get_text()

    prs = Presentation()
    prs.slides.add_slide(prs.slide_layouts[0]).shapes.title.text = "Presentasi Tugas"
    pb = io.BytesIO()
    prs.save(pb)
    r = post("/convert/office-to-pdf", "tugas.pptx", pb.getvalue())
    assert r.status_code == 200 and "Presentasi Tugas" in fitz.open(stream=r.content, filetype="pdf")[0].get_text()


def test_pdf_to_word():
    r = post("/convert/pdf-to-word", "laporan.pdf", make_pdf())
    assert r.status_code == 200, r.text
    from docx import Document

    text = "\n".join(p.text for p in Document(io.BytesIO(r.content)).paragraphs)
    assert "Halaman 1" in text


def test_pdf_to_excel_finds_table():
    r = post("/convert/pdf-to-excel", "nilai.pdf", make_pdf())
    assert r.status_code == 200, r.text
    from openpyxl import load_workbook

    ws = load_workbook(io.BytesIO(r.content))["Hal 1"]
    values = [c.value for row in ws.iter_rows() for c in row if c.value]
    assert "Ani" in values and "90" in values


def test_pdf_to_ppt_one_slide_per_page():
    r = post("/convert/pdf-to-ppt", "slide.pdf", make_pdf(pages=3))
    assert r.status_code == 200, r.text
    from pptx import Presentation

    assert len(Presentation(io.BytesIO(r.content)).slides) == 3


@needs_gs
def test_compress_shrinks_images():
    src = make_pdf(pages=2, image=True)
    r = post("/compress", "besar.pdf", src, level="high")
    assert r.status_code == 200, r.text
    assert r.headers["x-compressed"] == "true"
    assert len(r.content) < len(src)
    assert fitz.open(stream=r.content, filetype="pdf").page_count == 2


@needs_gs
def test_compress_returns_original_when_no_gain():
    src = make_pdf(pages=1)
    r = post("/compress", "kecil.pdf", src, level="low")
    assert r.status_code == 200
    if r.headers["x-compressed"] == "false":
        assert r.content == src


def test_rejects_wrong_type_and_locked_pdf():
    assert post("/convert/pdf-to-word", "x.pdf", b"bukan pdf sama sekali").status_code == 415
    assert post("/convert/office-to-pdf", "x.docx", make_pdf()).status_code == 415
    r = post("/convert/pdf-to-word", "kunci.pdf", make_pdf(password="abc"))
    assert r.status_code == 422 and "terkunci" in r.json()["detail"]
    assert post("/compress", "a.pdf", make_pdf(), level="ultra").status_code == 400


def test_rejects_too_big(monkeypatch):
    import app as appmod

    monkeypatch.setattr(appmod, "MAX_BYTES", 1000)
    assert post("/convert/pdf-to-word", "a.pdf", make_pdf()).status_code == 413


def test_cors_only_for_allowed_origin():
    ok = client.options("/compress", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    bad = client.options("/compress", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


def test_temp_files_are_removed():
    import tempfile
    from pathlib import Path

    before = set(Path(tempfile.gettempdir()).glob("olahpdf-*"))
    post("/convert/pdf-to-ppt", "a.pdf", make_pdf(pages=1))
    after = set(Path(tempfile.gettempdir()).glob("olahpdf-*"))
    assert after == before
