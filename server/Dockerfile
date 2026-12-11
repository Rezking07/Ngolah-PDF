# Server konversi OlahPDF. Bisa dijalankan di Render (free web service) atau host Docker mana pun.
FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

# LibreOffice (tanpa GUI) untuk Office -> PDF, Ghostscript untuk kompresi,
# font umum supaya dokumen Indonesia/Inggris tampil rapi
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libreoffice-writer-nogui libreoffice-calc-nogui libreoffice-impress-nogui \
      ghostscript fonts-dejavu fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea fonts-noto-core \
 && rm -rf /var/lib/apt/lists/*

# jalankan sebagai user biasa, bukan root
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
RUN pip install --user -r requirements.txt

COPY --chown=user app.py workers.py ./

# Render mengisi PORT sendiri; bawaan 7860 untuk lokal.
# 512 MB RAM di tier gratis: satu pekerjaan sekaligus, file maks. 25 MB.
ENV PORT=7860 CONCURRENT_JOBS=1 MAX_UPLOAD_MB=25 JOB_TIMEOUT_SECONDS=180
EXPOSE 7860
# --no-access-log: tidak mencatat permintaan sama sekali
CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port ${PORT} --no-access-log --proxy-headers --forwarded-allow-ips='*'"]
