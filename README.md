# Aer

Aer is a local-first Windows chatbot powered by Ollama. Chat inference and optional voice input/output run on this PC; no cloud AI provider or API key is used. Desktop control is intentionally not part of the current chatbot and is reserved for a later continuation.

## Run

On this configured PC, double-click [Start Aer.cmd](Start%20Aer.cmd), or run `npm start`.

For a new Windows 10/11 PC:

```powershell
npm install
py -3.14 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r speech/requirements.txt
npm run setup:local
npm start
```

`setup:local` installs the project-owned Ollama runtime, Qwen3-VL 2B Instruct, Whisper Small, and Kokoro speech files. Aer starts Ollama on loopback port 11435 with cloud features disabled and rejects cloud-tagged model names.

## Chat and voice

- Type a message and press Enter, or use **Voice** for local microphone input and spoken replies.
- **New chat** clears the in-memory conversation context. Context is also discarded when Aer exits.
- **Stop** cancels an active reply or speech playback.
- `Ctrl + Shift + Space` opens Aer and toggles local voice; `Ctrl + Shift + Esc` stops the current turn.

Regular chat goes directly to the selected local Ollama model. Aer uses its local deterministic helpers for greetings and arithmetic. For time-sensitive questions, Aer can answer from its locally cached BBC Technology, NASA, Python Blog, and Ollama release feeds. The feed refresh fetches public sources while Aer is open; it is not model training.

## Local settings and data

Settings contains the Ollama model, local speech recognition language and voice, and public-feed refresh toggle. Audio, transcripts, chat inference, and conversation memory stay on this PC. Public feed entries are stored locally. There is no API-key storage or cloud fallback.

## Deferred desktop-agent work

The earlier desktop agent implementation remains in `desktop/agent.cjs`, `desktop/bridge.cjs`, `desktop/actions.cjs`, and related modules for a later continuation. The current `desktop/main.cjs` does not import or invoke those modules, and the chatbot UI exposes no screen capture, app-control, review, or desktop-action controls.

## Project files

- Electron main process and chatbot IPC: [desktop/main.cjs](desktop/main.cjs)
- Local Ollama response and knowledge handling: [desktop/local-provider.cjs](desktop/local-provider.cjs)
- Ollama lifecycle: [desktop/local-runtime.cjs](desktop/local-runtime.cjs)
- Local speech bridge: [desktop/local-speech.cjs](desktop/local-speech.cjs)
- Chat UI: [ui/index.html](ui/index.html), [ui/app.js](ui/app.js), [ui/styles.css](ui/styles.css)
- Local voice UI: [ui/local-voice.js](ui/local-voice.js)
