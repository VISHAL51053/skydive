"""Private stdio worker: local audio only, no HTTP listener or cloud fallback."""
import os
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
import sys
import json
import base64
import io
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
recognizer = None
synthesizer = None
sys.stdout.reconfigure(encoding="utf-8")
sys.stdin.reconfigure(encoding="utf-8")

def process(request):
    global recognizer, synthesizer
    operation = request.get("op")
    if operation == "status":
        import importlib.util
        ready = all((MODELS / name).exists() for name in ["whisper-small/model.bin", "kokoro-v1.0.onnx", "voices-v1.0.bin"])
        installed = all(importlib.util.find_spec(name) is not None for name in ["faster_whisper", "kokoro_onnx", "soundfile"])
        return {"ready": ready and installed, "modelsReady": ready, "packagesReady": installed}
    if operation == "transcribe":
        audio = base64.b64decode(request["audio"], validate=True)
        if len(audio) > 4_000_000:
            raise ValueError("Audio segment is too large")
        language = request.get("language", "en")
        if language not in ["en", "hi", "auto"]:
            raise ValueError("Unsupported recognition language")
        if recognizer is None:
            from faster_whisper import WhisperModel
            recognizer = WhisperModel(str(MODELS / "whisper-small"), device="cpu", compute_type="int8", cpu_threads=4, num_workers=1, local_files_only=True)
        # Our client sends PCM WAV. Decode explicitly rather than depending on
        # PyAV's changing container API; Whisper accepts a 16 kHz float array.
        import numpy as np
        import soundfile as sf
        samples, rate = sf.read(io.BytesIO(audio), dtype="float32", always_2d=True)
        if rate < 8000 or rate > 48000 or len(samples) / rate > 25:
            raise ValueError("Audio must be at most 25 seconds at 8–48 kHz")
        samples = samples.mean(axis=1)
        if rate != 16000:
            samples = np.interp(np.arange(round(len(samples) * 16000 / rate)) * rate / 16000,
                                np.arange(len(samples)), samples).astype(np.float32)
        segments, info = recognizer.transcribe(samples, language=None if language == "auto" else language,
            beam_size=5, vad_filter=True, condition_on_previous_text=False,
            vad_parameters={"min_silence_duration_ms": 500}, no_speech_threshold=0.6)
        kept = [s.text.strip() for s in segments if s.no_speech_prob < 0.6 and s.avg_logprob > -1.2]
        return {"text": " ".join(kept).strip(), "language": info.language, "languageProbability": info.language_probability}
    if operation == "speak":
        text = request.get("text", "").strip()
        voice = request.get("voice", "af_heart")
        if voice not in ["af_heart", "af_bella", "am_adam", "bf_emma", "bm_george"]:
            raise ValueError("Unsupported local voice")
        if not text or len(text) > 1200:
            raise ValueError("Speech text must be 1–1200 characters")
        if synthesizer is None:
            import onnxruntime as ort
            from kokoro_onnx import Kokoro
            options = ort.SessionOptions()
            options.intra_op_num_threads = 4
            session = ort.InferenceSession(str(MODELS / "kokoro-v1.0.onnx"), sess_options=options, providers=["CPUExecutionProvider"])
            synthesizer = Kokoro.from_session(session, str(MODELS / "voices-v1.0.bin"))
        samples, rate = synthesizer.create(text, voice=voice, speed=0.98, lang="en-gb" if voice.startswith("b") else "en-us")
        import soundfile as sf
        output = io.BytesIO()
        sf.write(output, samples, rate, format="WAV", subtype="PCM_16")
        return {"audio": base64.b64encode(output.getvalue()).decode("ascii"), "sampleRate": rate}
    raise ValueError("Unknown speech operation")

for line in sys.stdin:
    request = {}
    started = time.monotonic()
    try:
        request = json.loads(line)
        result = process(request)
        result["elapsedMs"] = round((time.monotonic() - started) * 1000)
        message = {"id": request["id"], "result": result}
    except Exception as error:
        message = {"id": request.get("id"), "error": str(error)}
    sys.stdout.write(json.dumps(message, ensure_ascii=False) + "\n")
    sys.stdout.flush()
