# Aer

Aer is a Windows chatbot powered by Google Gemini for text responses and local speech tools for optional voice input/output. Chat prompts are sent to Google; the API key stays in a local ignored `.env` file. Desktop control is intentionally not part of the current chatbot and is reserved for a later continuation.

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

`setup:local` installs the local speech files (and the bundled Ollama runtime retained for local/deferred workflows). Aer's active chat path uses the Gemini Developer API and requires `GEMINI_API_KEY`.

Create a local `.env` file in the project root with:

```dotenv
GEMINI_API_KEY=your_rotated_key_here
```

The `.env` file is ignored by git. Do not commit or share it. Aer reads the key in the Electron main process and sends it only in the Gemini API authentication header.

## Chat and voice

- Type a message and press Enter, or use **Voice** for local microphone input and spoken replies.
- **New chat** clears the in-memory conversation context. Context is also discarded when Aer exits.
- **Stop** cancels an active reply or speech playback.
- `Ctrl + Shift + Space` opens Aer and toggles local voice; `Ctrl + Shift + Esc` stops the current turn.

Regular chat and time-sensitive answers use Gemini. Aer uses its local deterministic helpers for greetings and arithmetic. For time-sensitive questions, Aer includes matching entries from its locally cached BBC Technology, NASA, Python Blog, and Ollama release feeds as evidence in the Gemini prompt. The feed refresh fetches public sources while Aer is open; it is not model training.

## Local settings and data

Settings contains the Gemini model, local speech recognition language and voice, and public-feed refresh toggle. Audio processing and conversation memory stay on this PC; chat prompts and cached feed evidence are sent to Google. On Google's Free tier, prompts and responses may be used to improve Google products. The API key is not stored in Aer settings or exposed to the renderer.

## Deferred desktop-agent work

The earlier desktop agent implementation remains in `desktop/agent.cjs`, `desktop/bridge.cjs`, `desktop/actions.cjs`, and related modules for a later continuation. The current `desktop/main.cjs` does not import or invoke those modules, and the chatbot UI exposes no screen capture, app-control, review, or desktop-action controls.

## Project files

- Electron main process and chatbot IPC: [desktop/main.cjs](desktop/main.cjs)
- Gemini response and knowledge handling: [desktop/gemini-provider.cjs](desktop/gemini-provider.cjs)
- Ollama lifecycle: [desktop/local-runtime.cjs](desktop/local-runtime.cjs)
- Local speech bridge: [desktop/local-speech.cjs](desktop/local-speech.cjs)
- Chat UI: [ui/index.html](ui/index.html), [ui/app.js](ui/app.js), [ui/styles.css](ui/styles.css)
- Local voice UI: [ui/local-voice.js](ui/local-voice.js)
