# مجلد التفريغات الواردة

ضع ملفات التفريغ هنا بصيغة JSON، واسم كل ملف = معرّف الفيديو على يوتيوب.

```
incoming/transcripts/<video_id>.json
```

الصيغ المقبولة:

```json
{ "videoId": "XXXXXXXXXXX", "lang": "ar", "segments": [ { "start": 0, "end": 4, "text": "…" } ] }
```

- أو `segments: [{ "t": 0, "d": 4, "text": "…" }]`
- أو مصفوفة مباشرة: `[ { "start": 0, "end": 4, "text": "…" } ]`
- أو ملف json3 من يوتيوب كما هو، أو ملف `.vtt` (نص).

بعد وضع الملفات:

```bash
node qa/merge-transcripts.mjs --dir incoming/transcripts --build --deploy
```
