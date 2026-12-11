# Server konversi OlahPDF untuk Hugging Face Spaces (SDK: docker, port 7860)
FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

# LibreOffice (tanpa GUI) untuk Office -> PDF, Ghostscript untuk kompresi,
# font umum supaya dokumen Indonesia/Inggris tampil rapi
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libreoffice-writer-nogui libreoffice-calc-nogui libreoffice-impress-nogui \
      ghostscript fonts-dejavu fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea fonts-noto-core \
 && rm -rf /var/lib/apt/lists/*

# Spaces menjalankan container sebagai user 1000
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
RUN pip install --user -r requirements.txt

COPY --chown=user app.py workers.py ./

EXPOSE 7860
# --no-access-log: tidak mencatat permintaan sama sekali
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860", "--no-access-log", "--proxy-headers"]
