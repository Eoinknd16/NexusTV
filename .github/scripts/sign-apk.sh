#!/usr/bin/env bash
# Signs a Nexus APK for release with apksigner, using the signing bundle in the
# NEXUS_ANDROID_SIGNING secret (base64 of a .tgz holding old.p12, new.p12 and signing.env).
#
# The APK is signed with the current key (new.p12) plus a "lineage" proving the old key (old.p12,
# which was public in this repo until Dec 2026) handed over to it. Phones and Fire TVs on Android 9+
# accept it as an update to builds signed with the old key, keep their settings, and from then on
# refuse anything signed with the old key alone. Android 8 phones still check the old key.
#
#   sign-apk.sh unsigned.apk signed.apk
set -euo pipefail
IN="$1"; OUT="$2"
if [ -z "${NEXUS_ANDROID_SIGNING:-}" ]; then
  echo "::error::The NEXUS_ANDROID_SIGNING secret is missing (Settings > Secrets and variables > Actions)."
  exit 1
fi
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
printf '%s' "$NEXUS_ANDROID_SIGNING" | base64 -d | tar -xz -C "$W"
set -a; . "$W/signing.env"; set +a
OLD=(--ks "$W/old.p12" --ks-type PKCS12 --ks-key-alias "$OLD_ALIAS" --ks-pass env:OLD_PASS --key-pass env:OLD_PASS)
NEW=(--ks "$W/new.p12" --ks-type PKCS12 --ks-key-alias "$NEW_ALIAS" --ks-pass env:NEW_PASS --key-pass env:NEW_PASS)

"$BT/apksigner" rotate --out "$W/lineage" --old-signer "${OLD[@]}" --new-signer "${NEW[@]}"
if ! "$BT/zipalign" -c -p 4 "$IN" >/dev/null; then
  "$BT/zipalign" -f -p 4 "$IN" "$W/aligned.apk"; IN="$W/aligned.apk"
fi
"$BT/apksigner" sign "${OLD[@]}" --next-signer "${NEW[@]}" \
  --lineage "$W/lineage" --rotation-min-sdk-version 28 --out "$OUT" "$IN"
"$BT/apksigner" verify --verbose --print-certs "$OUT" | grep -E '^Verified using|certificate SHA-256 digest' || true
