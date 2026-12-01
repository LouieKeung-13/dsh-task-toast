## 1.0.4 - 2026-12-01

### Fixes
- Apply DSH Connection access checks to every HTTP route and fail closed when authentication cannot run.
- Move standalone Windows card button actions to the Host-owned process pipe.
- Retain verified direct-parent addresses for local subagent notification navigation and history.
- Close owned system notifications and disable stale callbacks when a Client unloads, including clicks awaiting window activation.
- Explain display-only tests without a source session, and label in-app presentation as an optional alternative to system banners.

### Verification boundary
- Regression tests cover access rejection and notification logic. Fresh Windows banner clicks in minimized and tray-hidden states still require desktop acceptance.

## 1.0.3 - 2026-11-24

### Fixes
- Keep the task notification Settings page renderable when Card, Window or Off is selected.
- Preview a selected completion sound; resume an unlocked background audio context when possible and allow the OS notification sound when custom audio cannot resume.
- Surface audio-resume failures in Settings instead of leaving system notifications silent.
- Keep the static and dynamic Client notification and sound-fallback paths aligned.
- Preserve native OS sound for error notifications; the selectable Soft/Clear cue is scoped to task-completion notifications.

### Documentation
- Rewrite the English and Chinese READMEs to reflect the current product, installation, market-managed updates, sound behavior and troubleshooting steps.
