#!/usr/bin/env python3
"""إزالة المقاطع المكررة المتتالية (بج النافذة الأولى) من ملفات التفريغ.
   المقطع المكرر = نفس النص بالحرف زي اللي قبله. بنحتفظ بالأول ونمدّ نهايته.
   الاستخدام: python3 qa/dedupe-transcripts.py [--dry]
"""
import json, glob, sys, os

dry = "--dry" in sys.argv
files = sorted(glob.glob("/workspace/dawah-portal/data/transcripts/*.json"))
changed = []
for f in files:
    d = json.load(open(f, encoding="utf-8"))
    segs = d.get("segments") or []
    if len(segs) < 2:
        continue
    out = [segs[0]]
    removed = 0
    for s in segs[1:]:
        prev = out[-1]
        if (s.get("text") or "").strip() and s["text"].strip() == (prev.get("text") or "").strip():
            prev["end"] = max(prev.get("end") or 0, s.get("end") or 0)
            removed += 1
            continue
        out.append(s)
    if removed:
        changed.append((os.path.basename(f), len(segs), len(out), removed))
        if not dry:
            d["segments"] = out
            json.dump(d, open(f, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

print(f"ملفات فيها تكرار: {len(changed)}")
for name, a, b, r in changed:
    print(f"  {name}: {a} → {b} (اتشال {r})")
