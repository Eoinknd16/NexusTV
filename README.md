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
