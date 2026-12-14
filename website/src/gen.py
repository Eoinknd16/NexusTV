"""Builds the Nexus-only clashpointgames.com into ../out (plain static HTML, one shared CSS)."""
import json, os, html

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, '..', 'out')
THEMES = json.load(open(os.path.join(ROOT, 'themes.json')))
GH = 'https://github.com/Eoinknd16'
DL = {
    'android': f'{GH}/ClashPointNexus-Android/releases/latest/download/Nexus-Android.apk',
    'samsung': f'{GH}/NexusTV/releases/latest/download/NexusTV.wgt',
    'firetv': f'{GH}/NexusTV/releases/latest/download/Nexus-FireTV.apk',
    'pc': f'{GH}/ClashPointNexus/releases/latest',
}
ISSUES = {'android': f'{GH}/ClashPointNexus-Android/issues', 'samsung': f'{GH}/NexusTV/issues', 'firetv': f'{GH}/NexusTV/issues',
          'pc': f'{GH}/ClashPointNexus/issues', 'live-tv': f'{GH}/NexusTV/issues', 'themes': f'{GH}/ClashPointNexus-Themes/issues'}
PREMIUM = {'Premiere', 'Obsidian', 'Velvet', 'Scope', 'Marquee', 'Screening-Room', 'Collection', 'Gallery'}

ICONS = {
    'phone': 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
    'tv': 'M3 5h18v12H3zM8 21h8',
    'stick': 'M9 3h6v14l-3 4-3-4zM12 7v2',
    'pc': 'M3 4h18v12H3zM9 20h6M12 16v4',
    'download': 'M12 4v11M7 10l5 5 5-5M5 20h14',
    'live': 'M3 7h18v12H3zM8 3l4 4 4-4',
    'check': 'M5 12l5 5 9-10',
    'palette': 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5S13 18 13 17s.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 11h.01M10 7.5h.01M15 7.5h.01',
    'user': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4.5-6 8-6s7 2 8 6',
    'remote': 'M9 2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 7h.01M10 11h4M10 15h4',
    'help': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01',
    'game': 'M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6l-1-1.1h-4l-1 1.1A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4zM7 11v3M5.5 12.5h3M16 12h.01M18 13.5h.01',
    'power': 'M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0',
    'grid': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    'refresh': 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
    'github': 'M9 19c-4 1.5-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21',
}


def ic(name, size=20):
    return f'<svg class="ic" width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true"><path d="{ICONS[name]}"/></svg>'


def e(s):
    return html.escape(s)


def page(path, title, desc, body, active=''):
    depth = path.count('/')
    up = '../' * depth
    links = [('Platforms', f'{up}index.html#downloads'), ('Themes', f'{up}nexus/themes.html'), ('Setup', f'{up}nexus/setup.html'), ('FAQ', f'{up}index.html#faq')]
    nav = ''.join(f'<a href="{h}"{" class=on" if n == active else ""}>{n}</a>' for n, h in links)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="https://clashpointgames.com/assets/nexus/hero-tv.jpg">
<meta name="theme-color" content="#050507">
<link rel="icon" href="{up}assets/nexus/ring.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{up}assets/nexus/site.css">
</head>
<body>
<header class="top"><div class="wrap bar">
<a class="brand" href="{up}index.html"><span class="ring"></span>NEXUS</a>
<nav class="links">{nav}</nav>
<div class="right"><a class="gh" href="{GH}/ClashPointNexus">GitHub</a><a class="btn white sm" href="{up}nexus/setup.html">Get Nexus</a>
<button class="menu" aria-label="Menu" onclick="document.body.classList.toggle('nav-open')"><span></span><span></span></button></div>
</div><nav class="drawer">{nav}<a href="{GH}/ClashPointNexus">GitHub</a></nav></header>
<main>
{body}
</main>
<footer class="foot"><div class="wrap bar">
<a class="brand small" href="{up}index.html"><span class="ring"></span>NEXUS<span class="muted"> · free and open source</span></a>
<nav class="links">{''.join(f'<a href="{h}">{n}</a>' for n, h in links)}<a href="{GH}/ClashPointNexus">GitHub</a></nav>
</div></footer>
<script src="{up}assets/nexus/site.js"></script>
</body>
</html>
"""


PLATS = [
    ('android', 'Android phone', 'phone', 'Remote, launcher and media player', 'APK', '2 min'),
    ('samsung', 'Samsung TV', 'tv', 'The full Nexus TV app on Tizen', '.wgt', '10 min'),
    ('firetv', 'Fire TV & Android TV', 'stick', 'The same TV app on a stick or box', 'APK', '5 min'),
    ('pc', 'Windows PC', 'pc', 'Game and media launcher for the TV', '.exe', '3 min'),
]


def plat_card(key, name, icn, desc, fmt, mins, up=''):
    return (f'<div class="card plat"><div class="row between"><span class="tile">{ic(icn, 24)}</span><span class="muted xs">Setup · {mins}</span></div>'
            f'<div><h3>{name}</h3><p class="muted">{desc}</p></div>'
            f'<div class="row gap8 push"><a class="btn white sm" href="{DL[key]}">{ic("download", 16)}{fmt}</a><a class="btn ghost sm" href="{up}nexus/{key}.html">Guide</a></div></div>')


FAQ = [
    ('Is Nexus free?', 'Yes. Every part of Nexus is free and open source, and the code is on GitHub.'),
    ('Do I need an account?', 'There is no Nexus account. Movies & TV uses your free Stremio account so your library and progress follow you.'),
    ('Which TVs does it work on?', 'Samsung smart TVs running Tizen, Amazon Fire TV sticks and Android TV boxes. Any TV with a Windows PC plugged in works too.'),
    ('Where do films and shows come from?', 'From the Stremio addons you choose to install, and live TV from your own playlist. Nexus doesn\'t provide any content itself.'),
    ('Can I use it without the phone app?', 'Yes. Each part works on its own. The phone app adds a remote, typing on the TV and waking the PC.'),
    ('Does it update itself?', 'Yes. Every version checks for updates and installs them for you, so you only download it once.'),
]


def faq_html(items):
    return ''.join(f'<details class="faq"><summary>{q}<span>+</span></summary><p>{a}</p></details>' for q, a in items)


def theme_card(t, up=''):
    cat = 'premium' if t['folder'] in PREMIUM else ('lite' if 'Lite' in t['name'] else 'classic')
    label = {'premium': 'Premium', 'lite': 'Lite (fast)', 'classic': 'Classic'}[cat]
    return (f'<a class="theme" data-cat="{cat}" href="{GH}/ClashPointNexus-Themes/tree/main/{t["folder"]}">'
            f'<img src="{up}assets/nexus/themes/{t["folder"]}.jpg" alt="{e(t["name"])} theme" loading="lazy">'
            f'<div class="tbody"><div><h4>{e(t["name"])}</h4><p class="muted xs">{label}</p></div></div>'
            f'<p class="tdesc">{e(t["desc"])}</p></a>')


def home():
    trio = ''.join(f'<div class="card"><div class="muted xs row gap8">{ic(i, 16)}{n}</div><h3 class="big">{t}</h3><p class="muted">{d}</p></div>' for n, i, t, d in [
        ('Your phone', 'phone', 'Remote and launcher', 'Control any Nexus screen with a D-pad or touchpad, type on the TV, wake the PC and send a show to the big screen.'),
        ('Your TVs', 'tv', 'Media centre', 'Films and series from your own addons, live TV with a guide, resume anywhere and profiles for the family.'),
        ('Your PC', 'pc', 'Game and media launcher', 'Every game and film in one place, used with a controller or your phone, and woken from across the room.')])
    feat = [t for t in THEMES if t['folder'] in ('Premiere', 'Marquee', 'Late-Night-Guide', 'Gallery', 'Obsidian')]
    themes = ''.join(f'<a class="shot" href="nexus/themes.html"><img src="assets/nexus/themes/{t["folder"]}.jpg" alt="{e(t["name"])} theme" loading="lazy"><span><b>{e(t["name"])}</b></span></a>' for t in feat)
    steps = ''.join(f'<div class="step"><span class="n">{k + 1}</span><div><h3>{t}</h3><p class="muted">{d}</p></div></div>' for k, (t, d) in enumerate([
        ('Choose your devices', 'Tick the devices you have to see only their downloads and guides.'),
        ('Install', 'One file per device, each with a step-by-step guide. Ten minutes at most.'),
        ('Pair with your phone', 'Open Nexus on your phone to pair your TVs and PC on the same Wi-Fi.')]))
    body = f"""
<section class="hero"><div class="glow"></div><div class="wrap hero-grid">
<div class="hero-text">
<h1>Every screen.<br>One Nexus.</h1>
<p class="sub">A media centre for your TVs, PC and phone</p>
<p class="lead">Films, series and live TV on your TVs, a game and media launcher on your PC, and your phone as the remote for all of them. Free and open source. Install only the parts you need.</p>
<div class="row gap12"><a class="btn white" href="nexus/setup.html">{ic('download', 18)}Get Nexus</a><a class="btn ghost" href="#downloads">Platforms</a></div>
<div class="row gap20 muted xs platforms">{''.join(f'<span class="row gap8">{ic(i, 16)}{n}</span>' for n, i in [('Android', 'phone'), ('Samsung TV', 'tv'), ('Fire TV', 'stick'), ('Windows', 'pc')])}</div>
</div>
<div class="hero-art"><img class="tvshot" src="assets/nexus/hero-tv.jpg" alt="Nexus on a TV"><img class="phoneshot" src="assets/nexus/hero-phone.jpg" alt="Nexus on a phone"></div>
</div></section>
<section class="wrap sec"><h2>What it does</h2><div class="grid3">{trio}</div></section>
<section class="wrap sec line" id="downloads"><div class="row between end"><h2>Downloads</h2><p class="muted">Each one is a separate download. They find each other on your Wi-Fi.</p></div>
<div class="grid4">{''.join(plat_card(*p) for p in PLATS)}</div>
<div class="card wide row gap16"><span class="tile">{ic('live', 22)}</span><div class="grow"><h3>Live TV</h3><p class="muted">Add your own IPTV playlist (M3U) for channels with a guide. Works in every version.</p></div><a class="btn ghost sm" href="nexus/live-tv.html">Guide</a></div></section>
<section class="sec line"><div class="wrap row between end"><div><h2>Themes</h2><p class="muted">Each theme changes the colours and the layout of the screens.</p></div>
<div class="row gap8"><a class="btn white sm" href="nexus/themes.html">All themes</a><a class="btn ghost sm" href="{GH}/ClashPointNexus-Themes#readme">Make your own</a></div></div>
<div class="strip">{themes}</div></section>
<section class="wrap sec line"><h2>How to set it up</h2><div class="grid3 steps">{steps}</div><a class="btn white" href="nexus/setup.html">{ic('download', 18)}Choose your setup</a></section>
<section class="wrap sec line faqsec" id="faq"><h2>FAQ</h2><div>{faq_html(FAQ)}</div></section>
<section class="wrap sec"><div class="cta"><span class="ring big"></span><h2>Get Nexus</h2><p class="muted">Free and open source, for Android, Samsung TV, Fire TV and Windows.</p><a class="btn white" href="nexus/setup.html">{ic('download', 18)}Choose your setup</a></div></section>
"""
    return page('index.html', 'Nexus: every screen, one Nexus', 'A free, open-source media centre for your TVs, PC and phone, with your phone as the remote.', body)


def setup():
    devs = ''.join(f'<button class="dev" data-k="{k}"><span class="row between">{ic(i, 26)}<span class="tick">{ic("check", 14)}</span></span><b>{n}</b><span class="muted xs">{d}</span></button>' for k, n, i, d, f, m in PLATS)
    plans = ''
    for k, n, i, d, f, m in PLATS:
        quick = GUIDES[k]['steps'][:3]
        steps = ''.join(f'<li>{s[0]}</li>' for s in quick)
        plans += (f'<div class="card plan" data-k="{k}" hidden><div class="row gap12">{ic(i, 24)}<h3>{n}</h3><span class="muted xs push-l">{m}</span></div>'
                  f'<ol class="mini">{steps}</ol><div class="row gap8"><a class="btn white sm" href="{DL[k]}">{ic("download", 16)}Download {f}</a><a class="btn ghost sm" href="{k}.html#guide">Full guide</a></div></div>')
    body = f"""
<section class="hero short"><div class="glow"></div><div class="wrap">
<h1 class="h1s">Get Nexus</h1><p class="lead">Tick the devices you have to see their downloads and setup steps.</p>
<div class="grid4 devs">{devs}</div></div></section>
<section class="wrap sec"><div id="plan-empty" class="muted">Tick at least one device above.</div>
<h3 id="plan-head" hidden>Your downloads <span class="muted" id="plan-count"></span></h3>
<div class="grid2" id="plans">{plans}</div>
<div class="card wide row gap16"><span class="tile">{ic('live', 22)}</span><div class="grow"><h3>Live TV</h3><p class="muted">Use your own playlist link (M3U) for channels with a guide. About 3 minutes.</p></div><a class="btn ghost sm" href="live-tv.html#guide">Live TV guide</a></div>
</section>"""
    return page('nexus/setup.html', 'Get Nexus', 'Pick your devices and get just the Nexus downloads and guides you need.', body, 'Setup')


GUIDES = {
    'android': {
        'title': 'Nexus for Android', 'icon': 'phone', 'fmt': '.apk', 'mins': '2 minutes',
        'lead': 'The Nexus phone app: a remote for every Nexus screen, a home screen (launcher) if you want one, and films, series and live TV on the phone.',
        'feats': [('remote', 'Remote for every screen', 'D-pad or touchpad for your TVs and PC, volume and power for Samsung TVs on the same Wi-Fi.'),
                  ('tv', 'Films, series and live TV', 'Your Stremio library and addons, resume anywhere, and your own IPTV playlist.'),
                  ('grid', 'Home screen', 'Use Nexus as your launcher, with ready-made layouts or your own blocks.'),
                  ('palette', 'Themes', 'The same themes as the TV and PC, with a swipe-through preview.'),
                  ('power', 'Wake the PC', 'Wake your gaming PC from the sofa (it must support waking over the network).'),
                  ('help', 'Help family', 'See when a family TV asks for help and fix it from your phone.')],
        'steps': [('Download the app', 'Open this page on your phone and tap Download .apk.'),
                  ('Install it', 'Open the downloaded file. If Android asks, allow your browser to install apps, then tap Install.'),
                  ('Open Nexus', 'Sign in to Stremio under You › Stremio account to bring over your library and addons.'),
                  ('Pair a TV (optional)', 'On the TV, show a pairing code. On the phone, go to Remote › ☰ › Pair a TV and type it in.'),
                  ('Link your PC (optional)', 'Open Nexus on the PC, then on the phone go to Devices and follow the steps.')],
        'needs': ['An Android phone', 'A free Stremio account for Movies & TV'],
        'faq': [('Does it update itself?', 'Yes. Nexus checks for updates and offers them in the app.'),
                ('Do I have to use it as my home screen?', 'No. It works as a normal app. Switching to it as your launcher is optional.')],
    },
    'samsung': {
        'title': 'Nexus for Samsung TV', 'icon': 'tv', 'fmt': '.wgt', 'mins': '10 minutes',
        'lead': 'The full Nexus TV app on Samsung smart TVs running Tizen. You need a Windows PC once to install it, then it updates itself.',
        'feats': [('tv', 'Films and series', 'From your Stremio addons, with your library and continue watching synced.'),
                  ('live', 'Live TV with a guide', 'Your own playlist with a guide, preview window, favourites and channel numbers.'),
                  ('palette', 'Themes', 'Change the colours and layout: Premiere, Marquee, Gallery and more.'),
                  ('user', 'Profiles', 'A profile for each person, and kids profiles with a PIN lock.'),
                  ('remote', 'Your phone as the remote', 'Browse, type searches and send links from the phone. Turn the TV on from the phone too.'),
                  ('help', 'Ask for help', 'One button asks for help; someone with the phone app can fix the TV remotely.')],
        'steps': [('Turn on Developer Mode', "On the TV, open Apps and press 1, 2, 3, 4, 5 on the remote. Switch Developer Mode on, enter your PC's IP address, then restart the TV."),
                  ('Install from a PC', 'On a Windows PC on the same Wi-Fi, open TizenBrew Installer, connect to your TV, choose Install from GitHub and enter Eoinknd16/NexusTV. Or download NexusTV.wgt and install it with your own Tizen tools.'),
                  ('Open Nexus TV', "It's in the TV's Apps like any other app. Pin it to the home screen."),
                  ('Sign in to Stremio', 'Go to Settings › Stremio account. Your addons and library show on the home screen.'),
                  ('Pair a phone (optional)', 'The TV shows a pairing code in Settings. On the phone, open Nexus › Remote › ☰ › Pair a TV.')],
        'needs': ['A Samsung smart TV running Tizen', 'A Windows PC on the same Wi-Fi (once, for TizenBrew Installer)', 'A free Stremio account', 'Optional: Nexus for Android as a remote'],
        'faq': [('Do I need the PC after installing?', 'No. Only for the first install.'),
                ('What does the TV store?', "Only Stremio's sign-in key, never your password. Help reports are only sent when you ask.")],
    },
    'firetv': {
        'title': 'Nexus for Fire TV & Android TV', 'icon': 'stick', 'fmt': '.apk', 'mins': '5 minutes',
        'lead': 'The Nexus TV app on Amazon Fire TV sticks and Android TV boxes. Install it once with Downloader, then it updates itself.',
        'feats': [('tv', 'Films and series', 'Your Stremio addons and library after one sign-in.'),
                  ('refresh', 'Progress synced', 'Watch progress and finished episodes follow you across devices.'),
                  ('live', 'Live TV', 'Your own IPTV playlist with a guide, channel switching and favourites.'),
                  ('remote', 'Your phone as the remote', 'Browse, cast and control from the Nexus phone app.')],
        'steps': [('Install Downloader', 'On the Fire TV home screen, search for "Downloader" and install it. It\'s the free orange app by AFTVnews.'),
                  ('Allow Downloader to install apps', 'In Settings › My Fire TV › Developer options, turn on "Install unknown apps" for Downloader. If Developer options is missing, open Settings › My Fire TV › About, press OK on the device name 7 times, then go back.'),
                  ('Download Nexus', 'Open Downloader, enter clashpointgames.com/tv and press Go. This always gets the newest version.'),
                  ('Install', 'When the download finishes, press Install, then Done. Delete the downloaded file when Downloader asks; Nexus stays installed.'),
                  ('Pin it (optional)', 'Hold Home, choose Apps, find Nexus at the bottom, press Menu and choose "Move to front".'),
                  ('Sign in to Stremio', 'Open Nexus, press ☰, go to Settings › Stremio account and sign in.'),
                  ('Pair a phone (optional)', 'On the TV, go to Settings › Control from your phone › Show a pairing code. On the phone, open Nexus › Remote › ☰ › Pair a TV.')],
        'needs': ['A Fire TV Stick or an Android TV box', 'A free Stremio account', 'Optional: Nexus for Android as a remote'],
        'faq': [('Developer options isn\'t showing', 'Press OK 7 times on the device name under Settings › My Fire TV › About.'),
                ('Downloader says the app wasn\'t installed', 'Check "Install unknown apps" is on for Downloader and there are a few hundred MB free, then try clashpointgames.com/tv again.'),
                ('Is it slow on an older Fire Stick?', 'Nexus uses lighter versions of its themes on Fire TV, with still backgrounds and no constant effects.')],
    },
    'pc': {
        'title': 'Nexus for PC', 'icon': 'pc', 'fmt': '.exe', 'mins': '3 minutes',
        'lead': 'A game and media launcher for the PC plugged into your TV, made for a controller and the sofa.',
        'feats': [('game', 'Games and films together', 'Your games and Movies & TV in one place on the big screen.'),
                  ('game', 'Made for a controller', 'Everything works with a gamepad from the sofa.'),
                  ('power', 'Wake from your phone', 'Once paired, if the PC supports waking over the network.'),
                  ('palette', 'Themes and plugins', 'The same themes as the TV, and plugins from the Nexus store.')],
        'steps': [('Download and run the installer', 'Run the setup .exe on the PC connected to your TV.'),
                  ('Open Nexus', 'Start it from the Start menu and pick up your controller.'),
                  ('Pair your phone (optional)', 'On your phone, go to Nexus › Devices and follow the steps.')],
        'needs': ['A Windows PC', 'A controller (recommended)', 'Optional: Nexus for Android'],
        'faq': [('Does it update itself?', 'Yes. Nexus for PC checks for updates.'),
                ('Can my phone wake the PC?', 'Yes, once paired, if the PC supports waking over the network.')],
    },
    'live-tv': {
        'title': 'Live TV in Nexus', 'icon': 'live', 'fmt': None, 'mins': '3 minutes',
        'lead': "Watch channels from your own IPTV playlist (M3U) with a TV guide. Nexus doesn't provide channels; it plays the playlist you add.",
        'feats': [('live', 'TV guide', "What's on now and next, from your playlist's guide or an XMLTV link."),
                  ('tv', 'Live preview', 'The current channel plays in a small window while you browse.'),
                  ('remote', 'Channel flicking', 'Up and down to change channel, type a number to jump, Back for the guide.'),
                  ('phone', 'Send from your phone', "Add the playlist on the phone and send it to the TV, so you don't type it on the TV.")],
        'steps': [('Turn it on', 'On the phone: You › Live TV. On a Samsung TV: Settings › Live TV.'),
                  ('Add your playlist', 'Paste the M3U link from your IPTV provider. A separate XMLTV guide link is optional.'),
                  ('Send it to the TV', 'On the phone, use Send to TV under the playlist.'),
                  ('Watch', 'Open the Live TV tab in Movies & TV.')],
        'needs': ['An M3U playlist link from your own provider', 'Any version of Nexus'],
        'faq': [('Does Nexus provide channels?', 'No. It only plays the playlist you add.'),
                ("A channel won't play", "Some streams don't work on every TV's player. Nexus says so, and you can keep changing channels.")],
    },
}


def guide(key):
    g = GUIDES[key]
    feats = ''.join(f'<div class="card"><span class="tile sm">{ic(i, 20)}</span><h3>{t}</h3><p class="muted">{d}</p></div>' for i, t, d in g['feats'])
    steps = ''.join(f'<li><h3>{t}</h3><p class="muted">{d}</p></li>' for t, d in g['steps'])
    needs = ''.join(f'<li>{n}</li>' for n in g['needs'])
    dl = (f'<a class="btn white" href="{DL[key]}">{ic("download", 18)}Download {g["fmt"]}</a>' if g['fmt'] else
          f'<a class="btn white" href="setup.html">{ic("download", 18)}Get Nexus</a>')
    others = ''.join(f'<a class="card link row gap12" href="{k}.html">{ic(i, 20)}<span>{n}</span></a>' for k, n, i, *_ in PLATS if k != key)
    shot = '<img class="tvshot flat" src="../assets/nexus/hero-tv.jpg" alt="Nexus on a TV">' if key != 'android' else '<img class="phoneshot flat" src="../assets/nexus/hero-phone.jpg" alt="Nexus on a phone">'
    body = f"""
<section class="hero short"><div class="glow"></div><div class="wrap hero-grid">
<div class="hero-text"><h1 class="h1s">{g['title']}</h1><p class="lead">{g['lead']}</p>
<div class="row gap12">{dl}<a class="btn ghost" href="#guide">Install guide</a></div></div>
<div class="hero-art single">{shot}</div></div></section>
<section class="wrap sec"><h2>Features</h2><div class="grid3">{feats}</div></section>
<section class="wrap sec line" id="guide"><h2>Install guide</h2><p class="muted">About {g['mins']}</p><ol class="guide">{steps}</ol>
<div class="grid2 gap"><div class="card"><h3>You need</h3><ul class="needs">{needs}</ul></div>
<div class="card"><h3>Questions</h3>{faq_html(g['faq'])}<p class="muted xs">Still stuck? <a href="{ISSUES[key]}">Ask on GitHub</a> and say what's on the screen.</p></div></div></section>
<section class="wrap sec line"><h2>Other versions</h2><div class="grid4">{others}</div></section>"""
    return page(f'nexus/{key}.html', g['title'], g['lead'], body, 'Platforms')


def themes_page():
    chips = ''.join(f'<button class="chip{" on" if k == "all" else ""}" data-f="{k}">{n}</button>' for k, n in [('all', 'All'), ('premium', 'Premium'), ('classic', 'Classic'), ('lite', 'Lite (fast)')])
    grid = ''.join(theme_card(t, '../') for t in THEMES)
    body = f"""
<section class="hero short"><div class="glow"></div><div class="wrap">
<div class="row between end"><h1 class="h1s">Themes</h1><a class="btn ghost sm" href="{GH}/ClashPointNexus-Themes#readme">Make your own</a></div>
<p class="lead">Each theme changes the colours and the layout. They work on the TV, PC and phone: pick one in Nexus under Themes. Lite themes skip the background artwork, so they're quicker on slower TVs.</p>
<div class="row gap8 chips">{chips}</div></div></section>
<section class="wrap sec"><div class="grid4 themes">{grid}</div></section>
<section class="wrap sec line"><h2>How to change theme</h2><ol class="guide">
<li><h3>Open Themes</h3><p class="muted">Phone: You › Look &amp; themes. Samsung and Fire TV: Settings › Theme. PC: Settings › Themes.</p></li>
<li><h3>Choose where it goes</h3><p class="muted">Use it everywhere, on the home screen only, or in Movies &amp; TV only.</p></li>
<li><h3>Adjust it</h3><p class="muted">Each theme has its own options for colours, fonts and layout.</p></li></ol></section>"""
    return page('nexus/themes.html', 'Nexus themes', 'Themes for Nexus that change the colours and the layout of every screen.', body, 'Themes')


def build():
    files = {'index.html': home(), 'nexus/setup.html': setup(), 'nexus/themes.html': themes_page()}
    for k in GUIDES:
        files[f'nexus/{k}.html'] = guide(k)
    for p, s in files.items():
        os.makedirs(os.path.dirname(os.path.join(OUT, p)) or OUT, exist_ok=True)
        open(os.path.join(OUT, p), 'w').write(s)
    print('\n'.join(files))


if __name__ == '__main__':
    build()
