#!/usr/bin/env python3
"""يضيف أو يستبدل صفوف مانيفست التفريغات لمعرّفات محددة.
الاستخدام: python3 qa/upsert-manifest.py ID [ID ...]
الصفوف الموجودة لنفس المعرّف بتتشال وبتتحل محلها صف جديد، فمافيش تكرار."""
import json, csv, io, sys, datetime, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAN = os.path.join(ROOT, "data/transcripts-manifest.csv")
CONTENT = os.path.join(ROOT, "data/dawah_content.json")
TDIR = os.path.join(ROOT, "data/transcripts")

titles, durs = {}, {}
def walk(o):
    if isinstance(o, dict):
        if o.get("video_id"):
            titles[o["video_id"]] = o.get("title") or ""
            durs[o["video_id"]] = o.get("duration_seconds") or ""
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
walk(json.load(open(CONTENT, encoding="utf-8")))

ids = sys.argv[1:]
if not ids:
    sys.exit("لازم معرّف واحد على الأقل")

rows = list(csv.reader(open(MAN, encoding="utf-8")))
head, body = rows[0], rows[1:]
mtime = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
new = []
for vid in ids:
    p = os.path.join(TDIR, vid + ".json")
    if not os.path.exists(p):
        sys.exit("مفيش ملف تفريغ للمعرّف " + vid)
    segs = json.load(open(p, encoding="utf-8"))["segments"]
    words = sum(len(s["text"].split()) for s in segs)
    new.append([vid, str(len(segs)), str(words), str(durs.get(vid, "")), mtime, titles.get(vid, "")])
keep = [r for r in body if r and r[0] not in set(ids)]
with open(MAN, "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
    w.writerow(head)
    for r in keep + new: w.writerow(r)
print("صفوف المانيفست:", len(keep) + len(new), "| ملفات التفريغ:", len([x for x in os.listdir(TDIR) if x.endswith('.json')]))
for r in new: print("  ", r[0], r[1], "مقطعًا", r[2], "كلمة")
