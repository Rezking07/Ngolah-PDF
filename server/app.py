"""Server konversi OlahPDF.

Hanya untuk alat yang tidak bisa berjalan di browser: konversi Office dan kompresi.
File diproses di folder sementara dan dihapus sebelum respons dikirim.
Nama dan isi file tidak pernah dicatat.
"""
from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import sys
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

MAX_BYTES = int(os.getenv("MAX_UPLOAD_MB", "50")) * 1024 * 1024
TIMEOUT = int(os.getenv("JOB_TIMEOUT_SECONDS", "120"))
RATE_LIMIT = int(os.getenv("RATE_LIMIT_PER_10_MIN", "40"))
ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:4173").split(",") if o.strip()]
HERE = Path(__file__).parent

MIME = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}
OFFICE_EXT = {".doc", ".docx", ".odt", ".rtf", ".xls", ".xlsx", ".ods", ".ppt", ".pptx", ".odp"}

app = FastAPI(title="OlahPDF converter", docs_url="/docs", redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Compressed", "X-Size-Before", "X-Size-After"],
    max_age=3600,
)

# satu atau dua pekerjaan berat sekaligus: tier gratis hanya punya sedikit CPU
SLOTS = asyncio.Semaphore(int(os.getenv("CONCURRENT_JOBS", "2")))
_hits: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if request.method == "POST":
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "?").split(",")[0].strip()
        now = time.monotonic()
        q = _hits[ip]
        while q and now - q[0] > 600:
            q.popleft()
        if len(q) >= RATE_LIMIT:
            return JSONResponse({"detail": "Terlalu banyak permintaan. Coba lagi beberapa menit lagi."}, status_code=429)
        q.append(now)
    return await call_next(request)


# ------------------------------------------------------------------ helpers


def sniff(head: bytes) -> str | None:
    if b"%PDF-" in head[:1024]:
        return "pdf"
    if head[:2] == b"PK":
        return "zip"  # docx/xlsx/pptx/odt
    if head[:4] == b"\xd0\xcf\x11\xe0":
        return "ole"  # doc/xls/ppt lama
    if head[:5] == b"{\\rtf":
        return "rtf"
    return None


async def save_upload(file: UploadFile, folder: Path, expect: set[str]) -> Path:
    ext = Path(file.filename or "").suffix.lower()
    if not ext or len(ext) > 6 or not ext[1:].isalnum():
        ext = ".bin"
    dst = folder / f"input{ext}"
    size = 0
    head = b""
    with dst.open("wb") as out:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_BYTES:
                raise HTTPException(413, f"File terlalu besar (maks. {MAX_BYTES // 1024 // 1024} MB).")
            if len(head) < 1024:
                head += chunk[: 1024 - len(head)]
            out.write(chunk)
    if size == 0:
        raise HTTPException(400, "File kosong.")
    kind = sniff(head)
    if kind not in expect:
        raise HTTPException(415, "Jenis file tidak didukung oleh alat ini.")
    if kind != "pdf" and ext not in OFFICE_EXT:
        raise HTTPException(415, "Ekstensi file Office tidak dikenali.")
    if kind == "pdf":
        check_pdf_open(dst)
    return dst


def check_pdf_open(path: Path) -> None:
    import pymupdf as fitz

    try:
        doc = fitz.open(path)
    except Exception:
        raise HTTPException(422, "PDF rusak atau tidak valid.")
    try:
        if doc.needs_pass:
            raise HTTPException(422, "PDF terkunci kata sandi. Buka dulu dengan alat Buka Kunci PDF.")
        if doc.page_count == 0:
            raise HTTPException(422, "PDF tidak punya halaman.")
    finally:
        doc.close()


def run(cmd: list[str], cwd: Path) -> None:
    try:
        proc = subprocess.run(cmd, cwd=cwd, capture_output=True, timeout=TIMEOUT, env={**os.environ, "HOME": str(cwd)})
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Proses terlalu lama dan dihentikan.")
    if proc.returncode != 0:
        # stderr tidak dikirim ke pengguna: bisa memuat path internal
        raise HTTPException(500, "Konversi gagal. File mungkin rusak atau formatnya tidak didukung.")


def download_name(original: str | None, ext: str) -> str:
    stem = Path(original or "hasil").stem[:120] or "hasil"
    return f"{stem}.{ext}"


def file_response(data: bytes, name: str, ext: str, headers: dict[str, str] | None = None) -> Response:
    ascii_name = (name.encode("ascii", "ignore").decode() or f"hasil.{ext}").replace('"', "")
    disp = f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(name)}"
    return Response(data, media_type=MIME[ext], headers={"Content-Disposition": disp, **(headers or {})})


async def job(fn):
    async with SLOTS:
        return await asyncio.to_thread(fn)


# ------------------------------------------------------------------ routes


@app.get("/")
def root():
    return {"name": "OlahPDF converter", "health": "/health", "docs": "/docs"}


@app.get("/health")
def health():
    return {
        "ok": True,
        "tools": ["office-to-pdf", "pdf-to-word", "pdf-to-excel", "pdf-to-ppt", "compress"],
        "libreoffice": shutil.which("soffice") is not None,
        "ghostscript": shutil.which("gs") is not None,
        "max_mb": MAX_BYTES // 1024 // 1024,
    }


@app.post("/convert/office-to-pdf")
async def office_to_pdf(file: UploadFile):
    with tempfile.TemporaryDirectory(prefix="olahpdf-") as tmp:
        folder = Path(tmp)
        src = await save_upload(file, folder, {"zip", "ole", "rtf"})

        def work():
            # profil LibreOffice terpisah per permintaan agar aman diproses paralel
            profile = (folder / "lo-profile").as_uri()
            run(["soffice", f"-env:UserInstallation={profile}", "--headless", "--norestore", "--nolockcheck",
                 "--convert-to", "pdf", "--outdir", str(folder / "out"), str(src)], folder)
            outs = list((folder / "out").glob("*.pdf"))
            if not outs:
                raise HTTPException(500, "Konversi gagal. File mungkin rusak atau formatnya tidak didukung.")
            return outs[0].read_bytes()

        data = await job(work)
    return file_response(data, download_name(file.filename, "pdf"), "pdf")


def _py_worker(kind: str, ext: str):
    async def endpoint(file: UploadFile):
        with tempfile.TemporaryDirectory(prefix="olahpdf-") as tmp:
            folder = Path(tmp)
            src = await save_upload(file, folder, {"pdf"})
            dst = folder / f"output.{ext}"

            def work():
                run([sys.executable, "-m", "workers", kind, str(src), str(dst)], HERE)
                return dst.read_bytes()

            data = await job(work)
        return file_response(data, download_name(file.filename, ext), ext)

    return endpoint


app.post("/convert/pdf-to-word")(_py_worker("pdf-to-word", "docx"))
app.post("/convert/pdf-to-excel")(_py_worker("pdf-to-excel", "xlsx"))
app.post("/convert/pdf-to-ppt")(_py_worker("pdf-to-ppt", "pptx"))

GS_PRESETS = {
    "low": ["-dPDFSETTINGS=/printer"],
    "medium": ["-dPDFSETTINGS=/ebook"],
    "high": ["-dPDFSETTINGS=/screen", "-dColorImageResolution=72", "-dGrayImageResolution=72"],
}


@app.post("/compress")
async def compress(file: UploadFile, level: str = Form("medium")):
    if level not in GS_PRESETS:
        raise HTTPException(400, "Level harus low, medium, atau high.")
    with tempfile.TemporaryDirectory(prefix="olahpdf-") as tmp:
        folder = Path(tmp)
        src = await save_upload(file, folder, {"pdf"})
        dst = folder / "output.pdf"

        def work():
            run(["gs", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.5", "-dNOPAUSE", "-dQUIET", "-dBATCH", "-dSAFER",
                 "-dDetectDuplicateImages=true", *GS_PRESETS[level], f"-sOutputFile={dst}", str(src)], folder)
            return src.read_bytes(), dst.read_bytes()

        before, after = await job(work)
    smaller = len(after) < len(before)
    data = after if smaller else before
    headers = {"X-Compressed": "true" if smaller else "false", "X-Size-Before": str(len(before)), "X-Size-After": str(len(data))}
    return file_response(data, download_name(file.filename, "pdf").replace(".pdf", "_kecil.pdf"), "pdf", headers)
