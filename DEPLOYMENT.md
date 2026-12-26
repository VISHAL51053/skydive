# Aer — Windows setup and launch

## This configured PC

Double-click [Start Aer.cmd](Start%20Aer.cmd), or run `npm start` from this directory. Text chat requires `GEMINI_API_KEY` in the project-root `.env` file (see [.env.example](.env.example)); voice processing remains local. The Gemini model can be changed in Settings.

Speak after selecting **Start talking**, then pause. Local speech processes one request at a time. Use **Interrupt reply** to cancel processing/playback and speak again, or **Stop** to end the session. Typed commands remain available even if microphone setup fails.

## Install on another Windows 10/11 PC

Prerequisites: Node.js 22.12 or newer, Python 3.14, internet for installation, and sufficient disk space for several GB of model files. Performance depends on CPU and RAM; development verification used this 16 GB Windows PC.

Copy the project source, including `desktop`, `native`, `ui`, `speech`, `scripts`, `tests`, package files, and launcher. Do **not** copy `.venv` as a portable Python installation: it references its original base interpreter. Create a fresh local `.env` with a Gemini API key on the target PC; do not commit or share it. Recreate the Python environment there:

```powershell
npm ci
py -3.14 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r speech/requirements.txt
npm run setup:local
npm test
npm run check
npm run test:local
npm run test:ui
npm run test:local-voice
npm run test:text
```

Test real desktop input separately while not using the keyboard/mouse:

```powershell
npm run test:desktop
npm run test:local-desktop
```

Then launch with `npm start` or the launcher. Allow microphone access in Windows privacy settings. Use a normal, non-administrator session unless the target application genuinely requires elevation; secure desktops are unsupported.

## Release boundary

This is a source installation and local launcher, **not a signed standalone installer**. The synthetic-microphone test does not verify the target PC's physical microphone, acoustics, or permissions. Run the checks on each target PC. See [repair report](REPAIR-REPORT.md) for measured results and known limits; passing these tests is not a guarantee that every arbitrary desktop task succeeds.
