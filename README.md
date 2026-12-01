# dsh-task-toast

[简体中文](README.zh.md)

Task-completion notifications for [DeepSeek Harness](https://www.deepseek.com/harness/) (DSH). When a task finishes, the plugin sends one system notification with an optional result preview. Clicking it brings the DSH window to the front and opens the conversation that produced the result, including when DSH is minimized or hidden in the tray.

## Features

- **System notifications only** on Windows and macOS. The plugin no longer opens a standalone card window and does not run PowerShell or shell scripts. When system notifications are unavailable, the prompt appears inside the DSH window instead.
- **Click to return to the source conversation.** On Windows and macOS Desktop, the main DSH window is restored, shown and focused before the conversation opens.
- **Result previews** of up to 240 characters of plain text. Previews can be turned off.
- **Optional Soft and Clear sounds**, synthesized locally. Task-completion alerts use the selected cue when it plays; otherwise the OS alert sound is allowed. Error alerts keep the OS default sound.
- **Focus-aware delivery** that does not interrupt a running conversation you are viewing.
- **Notification history and bilingual settings** (English and Simplified Chinese), with themes and per-source task options.
- **Updates managed by dshmarket.** The plugin does not overwrite installed files or run a package manager itself.

## Install

### DSH Desktop

Open **Plugins → Add plugin → Install third-party plugin**, then enter:

```text
https://github.com/LouieKeung-13/dsh-task-toast
```

Install and enable the plugin. The package includes prebuilt Host and Client files; installation does not require a local build step.

### DSH Web profile

```sh
dsh plugin --profile web add github:LouieKeung-13/dsh-task-toast
```

Replace `web` with the target profile if needed. The desktop profile is managed by the DSH Desktop app.

## Updates

**dshmarket** is the only marketplace channel. Marketplace listing requires a separate catalog review; once listed, manage updates in **Plugins → Plugin market → Installed**. Automatic marketplace checks only notify you and never install silently. A copy installed directly from GitHub does not become a marketplace installation.

After the Host reports a successful update, the plugin reloads through DSH's existing Host/Client reload mechanism. Refresh or restart if the Host asks you to. After upgrading from an older build that had the standalone card, fully quit and restart DSH once.

## Quick start

1. Open **Settings → Task notifications** and enable the plugin.
2. Make sure **Task completed** is set to **System notification**, and allow DSH to send notifications when the OS asks.
3. Keep **Show result summary** on for a short preview. Turn it off for sensitive work, because the OS may show notification text on the lock screen.
4. Optionally pick **Soft** or **Clear** under **Task completion sound**. Selecting a sound previews it.
5. Open an existing conversation, then go to Settings and click **Send test notification**. Minimize DSH, click the notification, and check that DSH comes back to the front with that conversation open.

The selected sound is stored in the current browser storage. Other notification settings and the queue live in the running Host process, so check them again after fully quitting DSH.

## Notification behavior

| Setting | Behavior |
| --- | --- |
| **System notification** | Sends one OS notification. If permission is denied, the API is unavailable or delivery fails, a prompt appears inside the DSH window with View, Later and Dismiss actions. |
| **Off** | Turns the category off. |
| **Show result summary** | Uses ordinary assistant text from the latest answered user turn. Reasoning, tool calls, tool results and older turns are excluded. |
| **Task completion sound** | Off, Soft or Clear, synthesized locally. Background audio policies can block Web Audio; system notifications then use the OS alert sound. |

The old **In-app** level migrates to **System notification** automatically. The standalone card and window-raise settings have been removed, and no manual cleanup is needed after upgrading.

System notifications carry a plain-text preview, not the full conversation. The plugin never renders HTML or executes result content. Banner duration, sound and notification-center retention are controlled by the OS. System notifications do not stay on top of other windows; to make banners more noticeable, adjust the OS settings:

- **Windows**: **Settings → System → Notifications → DeepSeek Harness**, turn on **Show notification banners** and **Show notifications in notification center**.
- **macOS**: **System Settings → Notifications → DeepSeek Harness**, set the alert style to **Alerts** so banners stay until you dismiss them.

While a conversation is running and you are viewing it, its completion notification is recorded in history only. It does not interrupt you and is not shown later.

## Do Not Disturb, Focus and full screen

During Windows Do Not Disturb, macOS Focus or a full-screen app, the OS sends notifications straight to the notification center without a banner. To let them through, allow DeepSeek Harness:

- **Windows 11**: **Settings → System → Notifications → Set priority notifications → Add apps**, then choose DeepSeek Harness.
- **macOS**: **System Settings → Focus →** (the Focus you use) **→ Allowed Apps → Add**, then choose DeepSeek Harness.

The same hint appears in Settings below the **Error** option.

## Clicking a notification

| Platform | Behavior |
| --- | --- |
| **Windows Desktop** | Uses DSH's own single-instance entry to restore, show and focus the main window, then opens the source conversation. Works when DSH is minimized or hidden in the tray. |
| **macOS Desktop** | Runs the system `/usr/bin/open dsh://open`; DSH's link handler restores and focuses the main window, then the source conversation opens. |
| **Web** | The browser tries to focus the tab, then the plugin opens the source conversation. Whether the tab comes to the front depends on the browser. |

DSH must still be running in the background; a notification click does not relaunch a DSH that has fully quit. Local subagent notifications also keep a verified direct-parent address, so they open even when the subagent list has not loaded in the Client.

## macOS support

The macOS build has not been tested on a real Mac. The code follows DSH's macOS interfaces, but notification display, sound and click-to-conversation have not been verified on hardware.

If something goes wrong on a Mac, email **markdlouis1995@gmail.com** or open a [GitHub issue](https://github.com/LouieKeung-13/dsh-task-toast/issues). Please include:

- macOS version and chip (Apple silicon or Intel);
- DSH version, and whether you use Desktop or Web;
- What happens: no notification, no sound, DSH does not come to the front, or the conversation does not open;
- A screenshot of **System Settings → Notifications → DeepSeek Harness**;
- Whether a Focus mode was on;
- Lines containing `[dsh-task-toast]` from the DSH log or the developer-tools console.

## Settings

- **Task completed / Error**: choose Off or System notification for each.
- **View result**: jump to the source conversation, or expand it inside the in-window prompt.
- **Show result summary / Only other sessions**: control previews and foreground filtering.
- **Task completion sound**: Off, Soft or Clear, with preview.
- **In-window prompt position / auto-dismiss**: apply only to the in-window prompt shown when system notifications are unavailable.
- **Appearance and history**: theme, language and notification history. The desktop static Host keeps up to 200 entries locally; dynamic plugin history is memory-only.

## Troubleshooting

### No notifications

- Check the category switches and the Host status in Settings.
- Check that the OS allows DeepSeek Harness to send notifications and that Do Not Disturb or Focus is not hiding them.
- Look for `[dsh-task-toast]` / `[task-toast]` errors in the DSH log or the Client console.

### Task notifications are silent

- Selecting **Soft** or **Clear** should play a preview immediately. If it does not, check DSH audio output and click **Preview** while DSH is in the foreground.
- Background Web Audio may be suspended. The plugin tries to resume it when a task arrives; if that fails, system notifications use the OS alert sound, which follows your OS settings.
- Check the OS notification sound and the per-app notification sound settings.

### Clicking a notification does not open the conversation

Keep DSH running in the background and test with a notification created by the current page. Notifications left over from before a restart, refresh or update are not valid tests; a plugin reload closes the notifications it owns and disables old callbacks.

**Send test notification** needs a source conversation to test navigation. If no conversation was open before you entered Settings, the page tells you the test has no navigation target.

## Uninstall

- **DSH Desktop**: uninstall from **Plugins → Installed plugins**.
- **DSH Web profile**:

  ```sh
  dsh plugin --profile web remove dsh-task-toast
  ```

## HTTP access control

Every HTTP route uses the DSH Connection access check and rejects untrusted origins and unauthenticated requests. Requests are refused when the check cannot run.

## Development

Requires Node.js 18 or later.

```sh
npm run build
npm test
node tests/stress-host.mjs
```

`lib/` is the static release build and `dynamic/` is the dynamic fallback build. Rebuild after changing sources. Do not edit an installed DSH profile directly during development.

## License

[MIT](LICENSE)
