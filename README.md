# Nexus TV

ClashPoint Nexus for Samsung and Fire TV: browse and play movies and TV through community addons, using the TV remote.

## Install

- **Samsung:** in [TizenBrew](https://github.com/reisxd/TizenBrew), add the GitHub module `Eoinknd16/NexusTV`.
- **Fire TV:** install the APK from [Releases](../../releases).

Then open **Settings** and log in to your addon account, or add an addon by its link. Only the login key is saved on the TV, never your password.

## Remote

| Key | Browsing | Player |
|---|---|---|
| Arrows | Move | ◀ ▶ seek (hold to go faster) · ▲ subtitles · ▼ show info |
| OK | Open | Pause / play |
| Back | Back | Stop and save your place |
| ⏯ / ⏩ / ⏪ / ⏹ | | Play-pause / seek / stop |

## Good to know

- Direct links play on the TV. Torrent-only sources are greyed out on Samsung.
- Updates are signed, and the installed apps check them before using them. TizenBrew modules load straight from GitHub without that check.
- **Remote support:** a TV can be helped remotely once it's been approved. It sends no details about what's on it unless the person helping asks for them.

## Development

The Samsung app is plain HTML, CSS and JavaScript with no build step. The Fire TV app is built from [ClashPointNexus-Android](https://github.com/Eoinknd16/ClashPointNexus-Android).
