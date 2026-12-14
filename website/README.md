# clashpointgames.com (Nexus only)

Plain static pages. `src/gen.py` writes the HTML into `out/`; the CSS, script, icons and images live in `out/assets/nexus/`.

- Change wording or pages: edit `src/gen.py`, then run `python3 src/gen.py`.
- Theme cards come from `src/themes.json` and `out/assets/nexus/themes/`.
- Put it live: zip the contents of `out/` as `nexus-site.zip`, put it next to `deploy-site.bat` with the VPS key, and run the .bat. It backs up the live site first.
