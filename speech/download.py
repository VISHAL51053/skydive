"""Explicit model download step; inference never downloads automatically."""
from pathlib import Path
import urllib.request
import os
from filelock import FileLock
from huggingface_hub import snapshot_download

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
MODELS.mkdir(exist_ok=True)
with FileLock(str(MODELS / ".speech-download.lock"), timeout=1800):
    print("Downloading Whisper Small multilingual (CPU int8 at runtime)...", flush=True)
    snapshot_download("Systran/faster-whisper-small", local_dir=str(MODELS / "whisper-small"),
                      allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.*", "preprocessor_config.json"])
    for name, expected_size in [("kokoro-v1.0.onnx", 325532387), ("voices-v1.0.bin", 28214398)]:
        target = MODELS / name
        if not target.exists() or target.stat().st_size != expected_size:
            print(f"Downloading {name}...", flush=True)
            temporary = target.with_suffix(target.suffix + f".{os.getpid()}.part")
            urllib.request.urlretrieve(f"https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/{name}", temporary)
            if temporary.stat().st_size != expected_size:
                raise RuntimeError(f"Incomplete download: {name}")
            temporary.replace(target)
print("Speech model files ready.", flush=True)
