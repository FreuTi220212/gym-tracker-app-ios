"""Build App/exercises.json from free-exercise-db (Unlicense / public domain).

Usage: python tools/make-library.py path/to/dist/exercises.json
Source: https://github.com/yuhonas/free-exercise-db
IDs are derived from the source id, so they stay the same on every rebuild.
"""
import json
import sys
import uuid

with open(sys.argv[1], encoding="utf-8") as f:
    source = json.load(f)

out = [
    {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "free-exercise-db/" + x["id"])).upper(),
        "name": x["name"].strip(),
        "muscle": x["primaryMuscles"][0].capitalize(),
        "secondary": [m.capitalize() for m in x["secondaryMuscles"]],
        "equipment": (x["equipment"] or "other").capitalize(),
        "steps": [s.strip().replace("\u2014", ", ") for s in x["instructions"] if s.strip()],
    }
    for x in source
]
out.sort(key=lambda x: x["name"].lower())
with open("App/exercises.json", "w", encoding="utf-8", newline="\n") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
print(len(out), "exercises")
