# Aer

A voice-first Windows desktop companion. Talk naturally, receive spoken replies, and delegate tasks across regular desktop applications. This is an independent implementation inspired by the interaction model of Skydive, not an OpenAI product or a copy of its private technology.

## Run

### OpenAI cloud setup

**No API charges:** close Aer, open [Setup Free Local.cmd](Setup%20Free%20Local.cmd), and save Settings. This uses the installed Qwen/Whisper/Kokoro models, not OpenAI. Alternatively select **Use local models — no API charges** in cloud Settings and save. A freely created OpenAI key does not itself include inference credits. Existing credit grants, if any, can cover cloud usage until exhausted; Aer cannot determine remaining credits from its model-access check. Quota errors now explain this distinction and do not trigger retries or automatic provider changes. Local mode has hardware/electricity costs and can be slower than cloud mode.

Close Aer if it is already running, then double-click [Setup OpenAI.cmd](Setup%20OpenAI.cmd). This opens Settings with OpenAI selected; local model downloads and Python speech dependencies are not required for cloud mode.

1. Paste your key into the password field in Aer, not into chat or a source file.
2. Confirm the desktop and voice model names are available to your API project. Select **Test OpenAI connection** to check authentication and model-list access without sending screenshots or audio. Restricted keys need model-list permission for this check; it does not verify billing or inference compatibility.
3. **Save settings** encrypts the key with Windows account protection. Select your display, then use **Start talking** for Realtime speech or type a small desktop task. API usage is billed separately from ChatGPT.
4. Use **Stop** or **Ctrl + Shift + Esc** to end the session.

The setup launcher does not start microphone capture or desktop actions. Cloud voice is AI-generated. Live cloud inference must still be verified with your valid key; a successful connection check is not an end-to-end test.

### Grok cloud setup

Aer can also use an xAI/Grok API key for screenshot-aware desktop tasks. Close Aer and double-click [Setup Grok.cmd](Setup%20Grok.cmd), or open Settings and select **Grok cloud (xAI)**. Paste your xAI key, choose a Grok model available to your account (the UI defaults to `grok-4`), test the connection, and save.

Grok uses xAI's OpenAI-compatible Chat Completions API for desktop actions and screen questions. Grok cloud voice is not supported by Aer's current OpenAI Realtime voice transport; use local voice or select OpenAI for cloud voice. xAI usage and billing are separate from OpenAI and ChatGPT.

**Repair update (December 16, 2026):** the original `qwen3-vl:4b` tag resolved to a Thinking model and timed out on this PC. The app now uses `qwen3-vl:2b-instruct` and migrates the original saved default automatically. Run `npm run setup:local` after updating an existing installation. On this configured PC, double-click [Start Aer.cmd](Start%20Aer.cmd) to launch. See [repair verification](REPAIR-REPORT.md) for current evidence and limits.

Requires Windows 10/11, Node.js 22.12+, and the project's isolated Python environment. **Local mode does not require any API key.** This machine has 16 GB RAM and integrated graphics; expect local vision to take longer than hosted models.

```powershell
npm install
npm run setup:local
npm start
```

1. Open **Settings**. Keep **Locally on this PC**, choose your voice, and select the display to control. No API key is used in this mode.
2. Choose **Start talking** and allow microphone access. Speak a sentence, then pause briefly. Whisper transcribes locally; Kokoro produces AI-generated English replies. Listening pauses during processing and playback to prevent the agent hearing itself; use **Interrupt reply** to speak again immediately.
3. Try a small task such as “Open Calculator and work out 24 times 7.” Text requests use the same desktop runtime.
4. Move your mouse or type to pause desktop actions. Give a new request to continue. **Stop** closes speech and cancels desktop work.

Shortcuts:

- **Ctrl + Shift + Space**: show Aer and toggle voice.
- **Ctrl + Shift + Esc**: stop the whole session.
- **Escape twice**: emergency stop while the native desktop service is running.

The small arrow switches between the main window and the always-on-top floating controller. Consequential actions flagged by the model appear in a review panel.

### First-time local setup on another PC

Create an isolated Python environment at `.venv`, then install [speech dependencies](speech/requirements.txt) into that environment before `npm run setup:local`. The setup command downloads the project-owned Ollama Windows runtime, Qwen3-VL 2B Instruct, Whisper Small, and Kokoro weights. Allow several GB of downloads and additional extracted disk space. Models are stored under the ignored `models/` directory; the runtime is under `runtime/`.

The included local voices speak **English**. Whisper recognition offers English, Hindi, and auto-detection, but selecting a recognition language does not add a matching TTS voice. Local mode has no automatic paid/cloud fallback.

### Daily knowledge

Aer downloads BBC Technology, NASA, Python Blog, and Ollama release RSS/Atom feeds. Each entry records its publication date, retrieval date, and source link. Answers can cite these sources; source buttons open the corresponding article in your browser.

- A refresh check runs hourly **while Aer is open**. Successfully refreshed sources are fetched again after 24 hours.
- Launching Aer catches up on missed updates. It does not wake the computer or run while the app is closed.
- **Refresh sources** runs a manual refresh. Disable automatic refresh in Settings for offline use.
- Source failures preserve the previous cache and appear in the knowledge status tooltip.
- “Latest” questions exclude items published more than seven days ago or retrieved more than two days ago.
- This is a limited source library, **not daily retraining or complete up-to-date knowledge of the internet**. No accuracy guarantee is implied by a citation. Aer abstains when it cannot ground a current answer in available sources.
- General questions are routed to the local answer model; screen/app requests go to the desktop loop. The first version uses a keyword router, so ambiguous requests may need rephrasing.

Manual refresh from a terminal: `npm run knowledge:refresh`.

## Implemented

- Local microphone capture, Whisper Small CPU/int8 recognition, Kokoro CPU speech, real microphone-level visualization, and interruption/cancellation handling.
- Local Qwen3-VL 2B Instruct via an isolated loopback-only Ollama service on port 11435. Model requests never select cloud models in local mode.
- Timestamped local RSS/Atom knowledge retrieval and daily in-app refresh.
- Optional OpenAI speech over WebRTC remains available when explicitly selected; Grok supports screenshot-aware desktop tasks but not cloud voice in this version.
- Voice tool delegation to the desktop runtime, with stale-turn fencing.
- Windows display capture and real native clicks, typing, key combinations, scrolling, pointer movement, and dragging.
- Selected-display coordinate mapping, including scaled captures and negative display origins.
- Per-action screen observation, action history, screen preview, and temporary click-through annotation overlays.
- Cancellation of model requests and queued work; physical-input monitoring and stale-observation guards.
- Encrypted local API-key storage using Electron safeStorage / Windows protection. Isolated renderer and narrow IPC interface.

No app-specific allowlist is imposed. The agent operates within the signed-in Windows user's permissions. It cannot operate UAC/secure desktops or bypass other OS protections. It does not expose arbitrary shell execution as a model tool.

## Verification and current limits

Verified on the development Windows machine:

- 33 automated tests covering action validation, scaled coordinates, cancellation, review rejection, errors, speech interruption, PCM encoding, knowledge parsing/freshness, and microphone cleanup.
- Actual Windows screen capture, click, text insertion, key combination, selection/replacement, and stale-input rejection in a disposable test application.
- Actual Electron UI: local Settings without an API key, screenshot preview, floating mode, and Stop; no renderer errors in this flow.
- Actual local WebRTC audio transport in both directions, data channel, and track cleanup using synthetic microphone input.
- Dependency audit: zero known vulnerabilities after installing Electron 45.7.0.

**Cloud mode remains unverified:** the available environment key returned `401 invalid_api_key`. It is not needed for local mode. Local model integration tests and their measured results are recorded below after execution; do not infer model accuracy from the transport/UI tests.

Other limits:

- Windows only. macOS needs a separate native adapter and testing on a Mac.
- Screen observation is screenshot-based between actions, not Skydive's proprietary continuous video pipeline. No latency or capability parity is claimed.
- Primary-monitor capture and input tested; multi-monitor mapping has unit coverage but needs physical multi-monitor testing.
- Annotation, drag, wheel, and double-click paths are implemented but have not each received end-to-end application testing.
- Sensitive-action classification is model-assisted, not a guaranteed security boundary. Review tasks and keep Stop accessible.
- Runs pause after 60 actions. Cloud calls time out after 60 seconds; local calls after 180 seconds. New requests can continue work; there is no durable cross-session conversation memory.
- Input is sent in short atomic batches; an OS-submitted input batch cannot be recalled after submission.
- Model names are configurable because account availability varies.

## Privacy

In **local mode**, microphone audio, transcripts, screenshots, and inference remain on the PC. The knowledge refresher sends ordinary public feed requests, not your questions, screenshots, or transcripts. Downloads require internet during setup. Aer keeps session data in memory; the latest screenshot stays in the UI until closing. Downloaded public knowledge is persisted under `data/knowledge.json`. Settings are saved in Electron's user-data directory.

In optional **OpenAI mode**, microphone audio and desktop screenshots are sent to OpenAI. Saved API keys use Windows-backed encryption. **Check screen** alone stays local in both modes.

OpenAI/provider retention is separate from local application storage; consult your API account's data settings. Responses requests set `store: false`; this does not claim zero provider retention.

## Tests

```powershell
npm test
npm run check
npm run test:desktop
npm run test:ui
npm run test:voice
npm run test:local
npm run test:local-voice
npm run test:text
npm run test:local-desktop
```

The desktop test briefly opens a test form and controls its input field. Do not use the mouse or keyboard during it. The UI and voice tests open separate test profiles, do not load your saved key, and do not contact the model API. The voice test uses a synthetic device, not your microphone. UI screenshots are written to the ignored `artifacts/` directory.

`test:local` runs the downloaded models: synthesizes speech, transcribes that audio, and checks a local reasoning answer. It saves a test WAV under `artifacts/`. It does not record your microphone or call a paid API.

## Source map

- [Desktop main process](desktop/main.cjs): windows, settings, permissions, IPC, and shortcuts.
- [Task runtime](desktop/agent.cjs): observe/action loop and cancellation.
- [Model and speech integration](desktop/provider.cjs): Responses and Realtime signaling.
- [Action validation](desktop/actions.cjs): input schema and coordinate translation.
- [Native bridge](desktop/bridge.cjs), [Windows service](native/windows.ps1), [Win32 input and capture](native/Desktop.cs).
- [Voice session](ui/voice.js): WebRTC, audio, transcripts, interruption, and cleanup.
- [Interface](ui/index.html), [UI behavior](ui/app.js), [styles](ui/styles.css).
- [Project scope](PROJECT.md).
- [Local model provider](desktop/local-provider.cjs), [runtime manager](desktop/local-runtime.cjs), [local speech bridge](desktop/local-speech.cjs).
- [Speech worker](speech/worker.py), [voice UI](ui/local-voice.js), [model installer](scripts/setup-local.cjs).
- [Knowledge refresh and retrieval](desktop/knowledge.cjs).

## API references

- [Computer use](https://developers.openai.com/api/docs/guides/tools-computer-use)
- [Realtime conversations](https://developers.openai.com/api/docs/guides/realtime-conversations)
- [WebRTC signaling](https://developers.openai.com/api/docs/guides/voice-webrtc?voice-api=realtime)

Development used the openai-docs, frontend-design, and 16-frontend-security skills. No Stitch design-generation tool was available.
