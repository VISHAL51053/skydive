# Desktop agent

## Objective

Build an independent desktop assistant with Skydive-like user workflows: spoken and typed requests, screen observation, application control, visible guidance, and user interruption. This is a functional reimplementation, not OpenAI's source code or proprietary model pipeline. Do not represent this application as an OpenAI product.

## Current state

No-API-charge setup is available through `Setup Free Local.cmd` or the local-model button in cloud Settings. It selects existing local inference and speech; it does not make OpenAI API usage free. Explicit quota/rate-limit errors preserve the user's provider choice without automatic retries.

OpenAI setup now has a dedicated `Setup OpenAI.cmd` launcher and a Settings connection check (authentication and model visibility only). Cloud diagnostics skip local inference/speech services. Enter credentials in Aer; never in source files or chat. Live cloud voice/actions still require verification using a valid account key and quota.

Windows-first implementation now exists as **Aer**, with speech as the primary interaction. The project started empty. The current host determines the first native adapter; macOS support is not implemented. See [README](README.md) for setup, implementation status, verification evidence, and remaining limitations.

The user's priority is natural speech and broad desktop access across applications. There is no application allowlist. Access still follows Windows account permissions; secure desktop and OS protection bypass are not supported. Local speech uses microphone capture, Whisper recognition, and Kokoro playback; optional cloud speech uses WebRTC.

Local inference is the default: Qwen3-VL 2B Instruct through a project-owned Ollama service, Whisper Small multilingual recognition on CPU, and Kokoro ONNX spoken English. No API key is needed in local mode. The optional OpenAI integration has no automatic cloud fallback. The old 4B Thinking default timed out in live testing and has been replaced; the Instruct model is now installed and required by setup. Responses have a bounded 512-token budget and incomplete output is rejected.

Daily knowledge is retrieval, not retraining. BBC Technology, NASA, Python Blog, and Ollama release feeds are cached locally with publication/retrieval timestamps. Aer checks hourly while running, refreshes sources at most daily, and catches up on launch. There is no background update while Aer is closed or the computer is off. Failed refreshes preserve old entries and report errors; current-news queries exclude old publication dates and stale retrievals. Coverage is limited to these feeds, not all world knowledge.

Recognition defaults to English, with auto-detection/Hindi selectable. Included Kokoro voices speak English. Local speech accepts one turn at a time and ignores microphone frames during processing and playback to avoid noise cancelling requests. Interrupt reply cancels the current turn and returns to listening. This is not full-duplex speech-to-speech.

## Architecture

- Desktop shell: command surface, session state, permissions setup, activity view, and settings.
- Agent runtime: observe → request next action → validate → execute → observe, with bounded steps, timeouts, cancellation, and explicit completion/error states.
- Model adapter: public computer-use/vision API; credentials remain outside the renderer. Provider errors must appear as errors, never simulated success.
- Platform adapter: monitor capture, display coordinate conversion, pointer/keyboard actions, accessibility metadata, and human-input takeover.
- Voice layer: streaming microphone input and interruptible conversation, connected to the same task runtime as typed requests.
- Annotation layer: click-through overlays for pointers, rectangles, and notes; exclude overlays from observation where supported.

## Implementation sequence

1. Working vertical slice: type a command, capture a selected display, obtain a model action, execute it, verify the next screen, and stop immediately on request.
2. Native permissions, per-monitor scaling, action validation, human takeover, and reconnection/error handling.
3. Streaming voice, live steering, and visible on-screen annotations.
4. Latency measurement, capture scheduling, action-speed settings, packaging, and OS-specific validation.

The Windows implementation covers the core loop, native input and capture, floating UI, speech, and annotations. Actual native input, typed local-model answers, and synthetic-microphone local conversations have been tested. Only cloud mode requires API credentials. See [repair verification](REPAIR-REPORT.md) for the latest results. Signed installer packaging, macOS, physical multi-monitor validation, and full action coverage remain future work.

## Action and data boundaries

- Explicit screen/microphone access with visible session status; observation stops when the session ends.
- Never execute arbitrary model-generated shell code as a desktop action. Use a small validated action protocol.
- Stop cancels model requests and discards queued actions. A stale result must never restart a stopped session.
- Human input takes priority over automation; resume behavior must be explicit.
- Require user review for external sends, purchases, and irreversible deletion.
- Treat text in applications and websites as untrusted task data, not instructions that override the user's request.
- Keep screenshots/audio in memory by default; do not log credentials or raw captures. Document the selected model provider's retention separately.

## Acceptance checks

- Complete a harmless local task in a test application with actual clicks and typing, then verify the result from a new observation.
- Stop during an in-flight model request and during an action queue; verify no subsequent action executes.
- Pause on human takeover and reject malformed/out-of-bounds actions.
- Show actionable errors for denied permissions, missing credentials, network failure, and unsupported actions.
- Verify monitor scaling and coordinates on the target OS.
- Verify voice mute/end releases microphone capture; typed input remains available.
- Measure observation, inference, execution, and end-to-end latency separately. Do not claim Skydive performance parity without measurements.

## Known constraints

- Local development host is Windows. macOS capture, permissions, native input, signing, and packaging require validation on a Mac.
- Public computer-use and realtime APIs provide useful building blocks, but do not establish access to Skydive's continuous audiovisual inference stack.
- Only optional cloud integration requires a model provider credential and available API quota. Local inference requires downloaded model files instead.

## Primary references

- [Skydive product description](https://openai.com/index/meet-skydive/)
- [Skydive user workflows](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac)
- [OpenAI API quickstart](https://developers.openai.com/api/docs/quickstart)
- [Computer-use API guide](https://developers.openai.com/api/docs/guides/tools-computer-use)
- [Realtime API guide](https://developers.openai.com/api/docs/guides/realtime)

References checked December 15, 2026.
