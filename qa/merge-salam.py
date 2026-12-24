#!/usr/bin/env python3
"""دمج قناة رسل السلام (العربية فقط) في بيانات الموقع وإزالة قوائمها القديمة من «مختارة»."""
import json, re

DATA = "/workspace/dawah-portal/data/dawah_content.json"
SALAM = "/workspace/dawah-portal/data/salam_channel.json"

d = json.load(open(DATA, encoding="utf-8"))
s = json.load(open(SALAM, encoding="utf-8"))

LVL = {"الأول": 1, "الاول": 1, "الثاني": 2, "الثالث": 3, "الرابع": 4, "الخامس": 5, "السادس": 6}


def order_key(title):
    m = re.search(r"المستوى\s+(\S+)", title)
    lvl = LVL.get(m.group(1), 99) if m else 98
    c = re.search(r"الدورة\s*(\d+)", title)
    course = int(c.group(1)) if c else 99
    return (lvl, course)


playlists = sorted(s["playlists"], key=lambda p: order_key(p["title"]))

chan = {
    "name": "Messengers of Peace Academy",
    "handle": "@mopacademy5584",
    "channel_id": "UCJgccOk_1MIpKAgbFPqVbWw",
    "url": "https://www.youtube.com/channel/UCJgccOk_1MIpKAgbFPqVbWw",
    "playlist_count": len(playlists),
    "uploaded_video_count": 0,
    "playlist_item_count_total": sum(len(p["videos"]) for p in playlists),
    "unique_video_count_across_playlists": len({v["id"] for p in playlists for v in p["videos"]}),
    "largest_playlist": max(playlists, key=lambda p: len(p["videos"]))["title"],
    "largest_playlist_video_count": max(len(p["videos"]) for p in playlists),
    "playlists": [],
    "standalone_videos": [],
}

for p in playlists:
    vids = []
    for v in p["videos"]:
        vids.append({
            "video_id": v["id"],
            "title": v["title"],
            "url": f'https://www.youtube.com/watch?v={v["id"]}',
            "duration_seconds": v["duration"],
            "published_at": None,
            "view_count": None,
            "thumbnail_url": f'https://i.ytimg.com/vi/{v["id"]}/hqdefault.jpg',
        })
    chan["playlists"].append({
        "title": p["title"],
        "url": f'https://www.youtube.com/playlist?list={p["playlist_id"]}',
        "playlist_id": p["playlist_id"],
        "video_count": len(vids),
        "extracted_item_count": len(vids),
        "description": None,
        "videos": vids,
    })

# remove this channel's old playlists from «قوائم مختارة»
before = len(d["selected_playlists"])
d["selected_playlists"] = [p for p in d["selected_playlists"]
                           if p.get("source_channel", {}).get("name") != "Messengers of Peace Academy"]
removed = before - len(d["selected_playlists"])

# replace an existing entry with the same name if present
d["channels"] = [c for c in d["channels"] if c.get("name") != "Messengers of Peace Academy"]
d["channels"].append(chan)

json.dump(d, open(DATA, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

print(f'قوائم القناة: {len(chan["playlists"])} · فيديوهات: {chan["playlist_item_count_total"]} · فريدة: {chan["unique_video_count_across_playlists"]}')
print(f'اتشال من «مختارة»: {removed} قائمة · الباقي: {len(d["selected_playlists"])}')
for p in chan["playlists"]:
    print(f'  {p["video_count"]:3d}  {p["title"]}')
