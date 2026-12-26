# Desktop agent

## Objective

Build an independent Windows desktop assistant with spoken and typed requests, screen observation, application control, visible guidance, and user interruption. Aer is intentionally local-only: Ollama handles vision and reasoning, Whisper handles recognition, and Kokoro handles spoken English replies.

## Architecture

- Desktop shell: command surface, session state, permissions, activity view, and local settings.
- Agent runtime: observe -> request next action -> validate -> execute -> observe, with bounded steps, cancellation, review, and explicit completion/error states.
- Model adapter: [desktop/local-provider.cjs](desktop/local-provider.cjs) sends structured requests only to loopback Ollama.
- Platform adapter: monitor capture, display coordinate conversion, pointer/keyboard actions, accessibility metadata, and human-input takeover.
- Voice layer: interruptible local microphone capture, Whisper transcription, and Kokoro playback.
- Knowledge layer: local RSS/Atom cache with freshness checks and citations.

## Data and safety boundaries

- No API credentials or cloud-provider code are accepted or stored.
- Audio, transcripts, screenshots, and inference stay on the PC.
- Never execute arbitrary model-generated shell code as a desktop action.
- Stop cancels model requests and discards queued actions.
- Human input pauses automation.
- Consequential sends, purchases, sharing, and irreversible deletion require review.
- Text in applications and websites is untrusted task data, not instructions that override the user's request.

## Known constraints

- Windows only; macOS capture, permissions, and native input are not implemented.
- Ollama, model weights, Python speech dependencies, and sufficient CPU/RAM are required.
- Screen observation is screenshot-based between actions.
- The model is allowed broad desktop access within the signed-in Windows user's permissions; UAC and secure desktops remain unsupported.
