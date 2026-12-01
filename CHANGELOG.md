## 1.0.5 - 2026-12-01

### Changes
- Remove the standalone card and window-raise features along with their PowerShell and shell scripts. The Host no longer starts script child processes.
- Reduce notification levels to Off and System notification. The old In-app level migrates to System notification. When system notifications are unavailable, the prompt appears inside the DSH window.
- Remove the `/topmost`, `/card` and `/card-action` HTTP routes.
- On macOS Desktop, a notification click runs `/usr/bin/open dsh://open` to restore and focus the main DSH window before opening the source conversation.
- Add Settings guidance for priority notifications during Do Not Disturb, Focus and full-screen apps.

### Documentation
- Rewrite the English and Chinese READMEs for system-notification-only behavior, click-to-conversation, banner settings and Do Not Disturb handling.
- State that macOS is untested on real hardware and ask for reports at markdlouis1995@gmail.com or GitHub Issues.

### Verification boundary
- Regression tests cover level migration, route removal and macOS activation arguments. Real clicks on Windows in minimized and tray-hidden states, and behavior on a real Mac, still require acceptance testing.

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
