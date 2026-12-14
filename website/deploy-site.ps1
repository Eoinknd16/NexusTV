# Puts the new Nexus-only website live on clashpointgames.com (your Oracle VPS).
# Double-click deploy-site.bat. It backs up the current site first, so it can be put back.
$ErrorActionPreference = 'Stop'
$Server = '130.162.188.190'
$Here   = Split-Path -Parent $MyInvocation.MyCommand.Path
$Zip    = Join-Path $Here 'nexus-site.zip'
$KeySrc = Join-Path $Here 'ssh-key-2026-07-20.key'

Write-Host ''
Write-Host '=== Nexus website: deploy ===' -ForegroundColor Cyan
if (-not (Test-Path $Zip)) { throw "nexus-site.zip isn't next to this script." }
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) { throw "Windows' SSH client isn't installed (Settings > Apps > Optional features > OpenSSH Client)." }

$SshDir = Join-Path $env:USERPROFILE '.ssh'
New-Item -ItemType Directory -Force $SshDir | Out-Null
$Key = Join-Path $SshDir 'oracle_vps.key'
if (Test-Path $KeySrc) {
    if (Test-Path $Key) { icacls $Key /grant:r "$($env:USERNAME):F" | Out-Null; Remove-Item $Key -Force }
    Copy-Item $KeySrc $Key -Force
    icacls $Key /inheritance:r /grant:r "$($env:USERNAME):R" | Out-Null
} elseif (-not (Test-Path $Key)) {
    throw "No SSH key on this PC. Copy ssh-key-2026-07-20.key next to this script, then run it again."
}
$Opts = @('-i', $Key, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15')

$User = $null
foreach ($u in 'ubuntu', 'opc') {
    & ssh @Opts -o BatchMode=yes "$u@$Server" 'echo ok' 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $User = $u; break }
}
if (-not $User) { throw "Couldn't log in to $Server with that key." }
Write-Host "Connected as $User." -ForegroundColor Green

& scp @Opts $Zip "$($User)@$($Server):~/nexus-site.zip"
if ($LASTEXITCODE -ne 0) { throw 'Copy failed.' }

$Remote = @'
set -e
command -v unzip >/dev/null || { sudo apt-get update -qq </dev/null && sudo apt-get install -y -qq unzip </dev/null; }
# Find the folder nginx serves clashpointgames.com from (not the support or markets parts).
ROOT=$(sudo nginx -T 2>/dev/null | python3 -c '
import sys, re
txt = sys.stdin.read(); blocks = []; depth = 0; cur = None
for line in txt.splitlines():
    s = line.split("#")[0].strip()
    if cur is None and re.match(r"^server\s*\{", s): cur = []; depth = 0
    if cur is not None:
        cur.append(s); depth += s.count("{") - s.count("}")
        if depth == 0: blocks.append(cur); cur = None
best = None
for b in blocks:
    names = " ".join(l for l in b if l.startswith("server_name")).split()
    if "clashpointgames.com" not in [n.rstrip(";") for n in names]: continue
    for l in b:
        m = re.match(r"^root\s+(\S+);", l)
        if m: best = m.group(1); break
    if best and any("443" in l for l in b if l.startswith("listen")): break
print(best or "")
')
if [ -z "$ROOT" ] || [ ! -f "$ROOT/index.html" ]; then echo "!! Couldn't find the website folder (got '$ROOT'). Nothing changed."; exit 1; fi
echo "Website folder: $ROOT"
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p ~/site-backups
sudo tar czf ~/site-backups/site-$STAMP.tgz -C "$ROOT" .
sudo chown $(id -u):$(id -g) ~/site-backups/site-$STAMP.tgz
echo "Backed up the current site to ~/site-backups/site-$STAMP.tgz"
OWNER=$(stat -c '%U:%G' "$ROOT/index.html")
rm -rf ~/nexus-site.new && mkdir -p ~/nexus-site.new && unzip -q -o ~/nexus-site.zip -d ~/nexus-site.new
sudo cp -r ~/nexus-site.new/. "$ROOT/"
sudo chown -R "$OWNER" "$ROOT/index.html" "$ROOT/nexus" "$ROOT/assets/nexus"
rm -rf ~/nexus-site.new ~/nexus-site.zip
# Pages that aren't about Nexus come off the site (kept in the backup, and moved aside, not deleted).
mkdir -p ~/site-backups/removed-$STAMP
for f in misfire.html misfire; do
  if [ -e "$ROOT/$f" ]; then sudo mv "$ROOT/$f" ~/site-backups/removed-$STAMP/ && echo "Took off the site: $f"; fi
done
echo ''
echo 'Other pages still on the site (tell Claude if any should go):'
sudo find "$ROOT" -maxdepth 2 -name '*.html' | sed "s|$ROOT/||" | grep -vE '^(index\.html|nexus/(setup|themes|android|samsung|firetv|pc|live-tv)\.html)$' || echo '  none'
echo ''
for p in / /nexus/setup.html /nexus/samsung.html /tv; do
  printf '%-22s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' https://clashpointgames.com$p --resolve clashpointgames.com:443:127.0.0.1 -k)"
done
echo ''
echo "To put the old site back: sudo tar xzf ~/site-backups/site-$STAMP.tgz -C $ROOT"
'@
# Sent as a file (not on the command line), because Windows strips quotes from ssh arguments.
$Remote = $Remote -replace "`r", ''
$Tmp = Join-Path $env:TEMP 'nexus-deploy.sh'
[IO.File]::WriteAllText($Tmp, $Remote)
& scp @Opts $Tmp "$($User)@$($Server):~/nexus-deploy.sh"
if ($LASTEXITCODE -ne 0) { throw 'Copy failed.' }
Remove-Item $Tmp -Force
& ssh @Opts "$($User)@$($Server)" 'bash ~/nexus-deploy.sh; s=$?; rm -f ~/nexus-deploy.sh; exit $s'
if ($LASTEXITCODE -ne 0) { throw 'The deploy stopped with an error (see above). The live site was left as it was unless it says otherwise.' }
Write-Host ''
Write-Host 'Done: https://clashpointgames.com' -ForegroundColor Green
