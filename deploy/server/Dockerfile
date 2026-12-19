FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1 \
    GRADIO_ANALYTICS_ENABLED=False \
    HF_HOME=/opt/hf

RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake ffmpeg libsndfile1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 1000 user

# llama.cpp is compiled for any x86-64 CPU with AVX2, not just the machine that builds the image.
COPY requirements.txt /tmp/requirements.txt
RUN CMAKE_ARGS="-DGGML_NATIVE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DGGML_AVX512=OFF \
    -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF" pip install --no-cache-dir -r /tmp/requirements.txt

WORKDIR /app
# Models are downloaded into the image (pinned revisions), so the app starts without the network.
COPY --chown=user engine.py chat_format.py /app/
RUN python -c "import engine; engine.download_all()" && chown -R user /opt/hf
COPY --chown=user . /app

USER user
ENV HF_HUB_OFFLINE=1
EXPOSE 7860
CMD ["python", "app.py"]
