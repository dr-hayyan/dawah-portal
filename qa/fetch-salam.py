#!/usr/bin/env python3
"""اسحب بيانات فيديوهات قوائم قناة رسل السلام (العنوان والمدة) من صفحات يوتيوب."""
import json, re, subprocess, sys, time, os

SRC = "/tmp/salam-playlists.json"
OUT = "/workspace/dawah-portal/data/salam_channel.json"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"

data = json.load(open(SRC, encoding="utf-8"))
playlists = [p for p in data["playlists"] if not re.search(r"[A-Za-z]{4,}", p["title"])]
print("قوائم عربية:", len(playlists))


def dur_to_sec(t):
    if not t:
        return 0
    parts = [int(x) for x in re.findall(r"\d+", t)]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    return 0


def fetch(pid):
    url = f"https://www.youtube.com/playlist?list={pid}&hl=ar"
    html = subprocess.run(
        ["curl", "-s", "-A", UA, "-H", "Accept-Language: ar", url],
        capture_output=True, text=True, timeout=60).stdout
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        return []
    d = json.loads(m.group(1))
    lockups = []

    def walk(o):
        if isinstance(o, dict):
            if "lockupViewModel" in o:
                lockups.append(o["lockupViewModel"])
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(d)
    out = []
    for l in lockups:
        try:
            img = l["contentImage"]["thumbnailViewModel"]["image"]["sources"][0]["url"]
            vid = re.search(r"/vi/([A-Za-z0-9_-]{11})/", img).group(1)
        except Exception:
            continue
        dur = ""
        try:
            b = l["contentImage"]["thumbnailViewModel"]["overlays"][0]["thumbnailBottomOverlayViewModel"]["badges"][0]
            dur = b["thumbnailBadgeViewModel"]["text"]
        except Exception:
            pass
        title = ""
        try:
            title = l["metadata"]["lockupMetadataViewModel"]["title"]["content"]
        except Exception:
            try:
                title = l["metadata"]["lockupMetadataViewModel"]["title"]["runs"][0]["text"]
            except Exception:
                pass
        out.append({"id": vid, "title": title.strip(), "duration": dur_to_sec(dur)})
    return out


result = []
for p in playlists:
    vids = fetch(p["playlist_id"])
    print(f'{len(vids):3d}  {p["title"][:60]}')
    result.append({
        "playlist_id": p["playlist_id"],
        "title": p["title"].strip(),
        "videos": vids,
    })
    time.sleep(0.4)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({
    "channel": "Messengers of Peace Academy",
    "handle": "@mopacademy5584",
    "channel_id": "",
    "playlists": result,
}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

total = sum(len(p["videos"]) for p in result)
missing = sum(1 for p in result for v in p["videos"] if not v["title"] or not v["duration"])
print(f"✓ {len(result)} قائمة · {total} فيديو · ناقص بيانات: {missing}")
