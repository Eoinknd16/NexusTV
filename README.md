# Nexus TV for Samsung (TizenBrew)

The TV side of Nexus, rebuilt as a web app for Samsung (Tizen) TVs. It runs through [TizenBrew](https://github.com/reisxd/TizenBrew), so there's no Tizen Studio or certificates. It loads from this repo, so every push updates the TV.

## Install on the TV

1. Open **TizenBrew** on the TV and open its module manager.
2. Add a module from GitHub: **`Eoinknd16/NexusTV`**. Depending on your TizenBrew version, this is typed as `gh/Eoinknd16/NexusTV` or picked as a GitHub module.
3. **Nexus TV** now appears in TizenBrew. Launch it from there.

## First run

- Go to **Settings**, then log in to your addon account. Your addons, library and continue-watching progress come across. Only the login key is saved on the TV, never your password.
- You can also paste an addon's `manifest.json` URL under Addons.

## Remote

| Key | Browsing | Player |
|---|---|---|
| Arrows | Move | ◀ ▶ seek (hold to go faster) · ▲ subtitles · ▼ show info |
| OK | Open | Pause / play |
| Back | Back | Stop and save your place |
| ⏯ / ⏩ / ⏪ / ⏹ | | Play-pause / seek / stop |

## Notes

- Direct-link sources play: debrid (Real-Debrid and similar), HTTP and HLS. Torrent-only sources are shown greyed out, because the TV can't stream torrents.
- Subtitles come from OpenSubtitles. Pick a default language in Settings, or press ▲ while watching.
- Plain HTML/CSS/JS in `app/`, with no build step. `package.json` holds the TizenBrew module info (`packageType: app`).

## Fire TV (Android) version

The Fire TV app is released here too, under [Releases](../../releases): `nexustv-vX-tv.apk`.
- Its source is shared with the phone app in [ClashPointNexus-Android](https://github.com/Eoinknd16/ClashPointNexus-Android) (the `tv` flavour).
- `.github/workflows/firetv.yml` checks for a new Nexus version every hour. When there is one, it builds the Fire TV APK from that exact source and publishes it here.
- The Fire TV app's built-in updater checks this repo.

## Signed updates

The TV apps only use an update once they've checked it's genuinely ours.

- **Samsung and Fire TV app code** (`app/`): "Sign TV app" signs every change on `main` for the Beta channel, and "Promote TV app to stable" signs the Stable channel. The signatures live on the `signatures` branch. The TVs check the signature (`app/nxverify.js` on Samsung, `WebTvActivity` on Fire TV) and download the files from the exact commit it names.
- **Fire TV APK**: each release is published as a draft, signed (`nexus-release.sig.json`), then released. The app checks the APK against that file before installing it.
- Signing uses the `NEXUS_RELEASE_KEY` secret (Ed25519). The APK itself is signed with the `NEXUS_ANDROID_SIGNING` secret.
- Samsung TVs that load Nexus TV straight from GitHub as a TizenBrew module get it through TizenBrew, which doesn't check signatures. The installed app (`NexusTV.wgt`) does.

## Remote support (`support-server/`)

Both TV apps (Fire TV and Samsung) can be helped remotely through a small server on the VPS at `https://support.clashpointgames.com`.

**Private by default:**
- While Nexus is open on the TV (only then), the TV asks the server "anything for me?" every 2 minutes, sending nothing but its ID. It asks every 2 seconds while you're "live" on it.
- It sends data only when you ask from your end: what's on screen, what's playing, addon account login, addons, problems (kept on the TV until asked for) and logs. Opening a TV in the dashboard, pressing Refresh or Get logs, going live, and the result of a fix all count as asking.

From the **Family TVs** screen in Nexus on your phone, or `https://support.clashpointgames.com/admin`, you can:
- show a message on screen
- re-sync the addon account
- add or remove addons (on their addon account too)
- clear the cache, restart or reset the app
- check for an update
- fetch logs
- open a title
- drive it with a remote control

New TVs must be approved before they accept fixes. Install or update the server with `install-support.bat`, which prints the admin key.
