# Nexus TV for Samsung (TizenBrew)

The TV side of Nexus, rebuilt as a web app for Samsung (Tizen) TVs. It runs through [TizenBrew](https://github.com/reisxd/TizenBrew), so there's no Tizen Studio or certificates. It loads from this repo, so every push updates the TV.

## Install on the TV

1. Open **TizenBrew** on the TV and open its module manager.
2. Add a module from GitHub: **`Eoinknd16/NexusTV`**. Depending on your TizenBrew version, this is typed as `gh/Eoinknd16/NexusTV` or picked as a GitHub module.
3. **Nexus TV** now appears in TizenBrew. Launch it from there.

## First run

- Go to **Settings**, then log in to Stremio. Your addons, library and continue-watching progress come across. Only the login key is saved on the TV, never your password.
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

## Remote support (`support-server/`)

Both TV apps (Fire TV and Samsung) check in with a small server on the VPS at `https://support.clashpointgames.com`. From the **Family TVs** screen in Nexus on your phone, or from `https://support.clashpointgames.com/admin`, you can:

- **See each TV:** whether it's online, which app version it runs, what's on screen, what's playing, its Stremio login, its addons, and recent problems (failed streams, crashes, sync errors).
- **Send fixes to it:**
  - show a message on screen
  - re-sync Stremio
  - add or remove addons (this changes their Stremio account too)
  - clear the cache, restart, or reset the app
  - check for an update
  - fetch its logs
  - open a title
  - drive it with a remote control: go "live" and key presses arrive in about 2 seconds

New TVs show up as "New" and must be approved before they accept fixes.

Install or update the server with `install-support.bat` (in your oracle folder). It prints the admin key you enter in the phone app or the web page.
