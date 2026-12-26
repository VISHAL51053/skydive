# Aer Gemini chatbot

## Current objective

Build a focused Windows chatbot that runs text conversations through Google Gemini. Voice is optional and uses local speech recognition and synthesis. The current app does not observe or control the desktop. Agent behavior is explicitly deferred to a later continuation.

## Current architecture

- Electron shell: [desktop/main.cjs](desktop/main.cjs) owns local chat IPC, cancellation, a short in-memory conversation history, settings, knowledge-feed refresh, and local speech IPC.
- Chat UI: [ui/index.html](ui/index.html), [ui/app.js](ui/app.js), and [ui/styles.css](ui/styles.css) provide the conversation, citations, settings, and composer.
- Model adapter: [desktop/gemini-provider.cjs](desktop/gemini-provider.cjs) calls the Gemini Developer API for normal conversation and cached-evidence answers.
- Secret loading: `GEMINI_API_KEY` is read from the ignored project-root `.env` file or the process environment in Electron's main process; it is never passed to the renderer or stored in Aer settings.
- Voice: [desktop/local-speech.cjs](desktop/local-speech.cjs) and [ui/local-voice.js](ui/local-voice.js) handle local transcription and speech playback.
- Knowledge: [desktop/knowledge.cjs](desktop/knowledge.cjs) refreshes and caches public RSS/Atom sources for time-sensitive questions.

## Deferred agent continuation

The existing [desktop/agent.cjs](desktop/agent.cjs), [desktop/bridge.cjs](desktop/bridge.cjs), [desktop/actions.cjs](desktop/actions.cjs), and native modules remain in the repository, but the current main process does not import them. Their former screen observation, app control, approval/review, and action loops are not part of the chatbot UI or message path. Reconnect or redesign them only as part of the later agent continuation.

## Local-data boundaries

- Chat prompts and locally cached evidence are sent to Google's Gemini API. On the Free tier, Google may use prompts and responses to improve its products. The API key is kept outside version control.
- Chat history is held in memory and kept to the latest ten user/assistant turns; **New chat** clears it.
- Speech processing and audio playback use local resources.
- Public feed refreshes do access those source websites while Aer is running; cached feed data stays local.
- The model cannot execute desktop actions in the current app.

## Known constraints

- Windows desktop build; a Gemini API key is required for text chat, and local speech packages are required for voice.
- Response speed and quality depend on the local machine and selected model.
- Current-question answers only use the locally available feed index; Aer is not a general live web search client.
