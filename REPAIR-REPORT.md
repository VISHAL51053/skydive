# Aer repair verification — December 16, 2026

## Root causes and fixes

1. **Default inference timed out.** The original `qwen3-vl:4b` resolved to Thinking weights. A real simple question hit the 180-second timeout. Installed `qwen3-vl:2b-instruct`, updated setup/defaults, and migrate the old saved default.
2. **Malformed desktop actions.** The shared permissive schema allowed `type` without `text`. Local decoding now uses action-specific required payloads.
3. **Repeated actions and weak completion evidence.** History now records typed text/keys. Observation includes foreground title and non-password focused-control accessibility values. Repeated identical typing is rejected, not executed silently.
4. **Voice requests could be superseded by background sound.** Local voice is now one turn at a time, with an explicit interruption control during processing and playback.
5. **Cancellation only discarded speech promises.** It now terminates outstanding serial worker computation, while retaining an idle worker's loaded models.
6. **Startup coupled unrelated services.** Configuration/text entry loads separately from native/speech diagnostics; service failures no longer prevent access to Settings. Worker failures include diagnostic details.
7. **Calculator shortcut bypassed cancellation.** Removed the untracked native-input shortcut; desktop tasks use the cancellable observe/action loop.
8. **Long answers pushed controls below the window.** Bounded desktop layout and scrolling keep command/Stop accessible. Added a small-window regression check.
9. Added single-instance handling and a double-click launcher.

## Verification

| Check | Result |
|---|---|
| Unit/regression tests | 33 passing |
| JavaScript syntax checks | Passing |
| Editor diagnostics | No errors reported |
| Production dependency audit | Zero known vulnerabilities |
| Local model/speech asset installation | Complete |
| Real local speech synthesis and recognition | Passing; about 5.4 s synthesis and 5.3 s transcription in the final integration run |
| Real local model arithmetic | Passing; about 5.9 s |
| Typed natural-language question in Electron | Passing; about 19.3 s, actual answer rendered and screenshot inspected |
| Synthetic microphone → Whisper → arithmetic command → Kokoro playback → Interrupt → Stop | Passing; no renderer errors |
| Actual native clicks, typing, selection/replacement, stale-input rejection | Passing in a disposable Windows form |
| Electron settings, typed arithmetic, screen preview, compact mode, Stop | Passing, including Stop visibility at 780×600 with a long reply |
| Model-directed desktop typing and fresh field verification | Passing; 17.2 s total, real model-selected action and actual Windows field assertion |

The voice UI test uses the deterministic arithmetic handler, not model inference. The separate typed-question and local integration tests exercise actual model inference. The final desktop test uses focused native-field evidence for planning and completion, not screenshot-only visual reasoning; screenshots are still captured between actions. No cloud provider is used by these checks.

## Files changed or added

- Runtime: [main](desktop/main.cjs), [preload](desktop/preload.cjs), [agent](desktop/agent.cjs), [local provider](desktop/local-provider.cjs), [speech bridge](desktop/local-speech.cjs).
- Native observation: [Windows service](native/windows.ps1), [desktop adapter](native/Desktop.cs).
- UI: [app](ui/app.js), [local voice](ui/local-voice.js), [markup](ui/index.html), [styles](ui/styles.css).
- Setup/testing: [package scripts](package.json), [model setup](scripts/setup-local.cjs), [local integration](scripts/local-smoke.cjs), [desktop model test](scripts/local-desktop-smoke.cjs), [native test](scripts/native-smoke.cjs), [voice UI test](scripts/local-voice-ui.cjs), [UI test](scripts/ui-smoke.cjs), [typed-command test](scripts/text-command-smoke.cjs).
- Regression coverage: [provider tests](tests/local-provider.test.cjs), [voice tests](tests/local-voice.test.cjs), [speech worker cancellation tests](tests/local-speech.test.cjs).
- Launch/docs: [launcher](Start%20Aer.cmd), [README](README.md), [project notes](PROJECT.md), [deployment guide](DEPLOYMENT.md), this report.
- Downloaded the new local Instruct model under the ignored model directory; previous model files were preserved.

## Limits and deployment status

- Screenshot-only vision remains CPU-bound; earlier attempts took approximately 54 seconds per action and did not reliably recognize completion. Focused native-field requests now use readable evidence and passed in 17.2 seconds end to end. Arbitrary screenshot-driven workflows are not certified by that result.
- Microphone validation used a synthetic input device, not the user's physical microphone or room acoustics.
- Cloud credentials/speech, physical multi-monitor operation, and arbitrary application workflows were not verified in this repair.
- This configured PC has a source-based launcher. A signed standalone installer has **not** been built. A fresh PC requires the setup in [DEPLOYMENT.md](DEPLOYMENT.md); the Python virtual environment is not portable.
- Windows secure/elevated desktops remain subject to normal OS restrictions. No “perfect agent” or universal action-accuracy guarantee is claimed.
- Sandbox-only Python and Electron startup failures were distinguished from normal app operation by rerunning the live tests outside the command sandbox. Electron's renderer sandbox was not disabled.

## Skills applied

- 64-frontend-debugging: trace and reproduce failures across UI, IPC, speech, model, and native input.
- 55-frontend-testing: real Electron flows, deterministic regression tests, error/cleanup checks, and screenshot inspection.
