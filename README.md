# Aer

Aer is a voice-first Windows desktop companion that runs model inference locally through Ollama. It observes the selected display, operates regular desktop applications, answers questions, and speaks responses without an API key or cloud account.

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

`setup:local` installs the project-owned Ollama runtime, Qwen3-VL 2B Instruct, Whisper Small, and Kokoro speech files. Aer starts Ollama on loopback port 11435 and rejects cloud-tagged model names.

## Local settings

Settings contains only local controls: Ollama vision model, Whisper recognition language, Kokoro speaking voice, action pace, target display, and local knowledge refresh. No OpenAI, Grok, cloud provider, API key, API-key storage, cloud voice, or cloud fallback exists in this build.

Audio, transcripts, screenshots, and model inference remain on the PC. Public knowledge feeds are fetched only while Aer is open and are stored locally.

## Interaction

1. Select **Start talking**, or type a request.
2. Move the mouse or type to pause desktop actions.
3. Review consequential actions before they execute.
4. Use **Interrupt reply**, **Stop**, or `Ctrl + Shift + Esc` to cancel work.

Shortcuts: `Ctrl + Shift + Space` toggles voice, `Ctrl + Shift + Esc` stops the session, and `Escape` twice triggers the native emergency stop.

## Daily knowledge

Aer caches BBC Technology, NASA, Python Blog, and Ollama release feeds with publication and retrieval timestamps. Refreshing is retrieval, not model training. Current questions are answered only when the local source library has recent evidence.

## Tests

```powershell
npm test
npm run check
npm run test:desktop
npm run test:ui
npm run test:local
npm run test:local-voice
npm run test:text
npm run test:local-desktop
```

The tests cover action validation, cancellation, review handling, local model schemas, speech interruption, local voice cleanup, knowledge freshness, native input, and the Electron UI. Model accuracy and microphone quality still depend on the target PC and installed local model.

## Source map

- Desktop shell: [desktop/main.cjs](desktop/main.cjs)
- Task runtime: [desktop/agent.cjs](desktop/agent.cjs)
- Local Ollama provider: [desktop/local-provider.cjs](desktop/local-provider.cjs)
- Local model contract: [desktop/local-contract.cjs](desktop/local-contract.cjs)
- Ollama runtime manager: [desktop/local-runtime.cjs](desktop/local-runtime.cjs)
- Local speech bridge: [desktop/local-speech.cjs](desktop/local-speech.cjs)
- Interface: [ui/index.html](ui/index.html), [ui/app.js](ui/app.js)
- Local voice UI: [ui/local-voice.js](ui/local-voice.js)
