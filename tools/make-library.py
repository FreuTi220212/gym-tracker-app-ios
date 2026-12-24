"""Build src/exercises.json from two free databases.

Usage: python tools/make-library.py <free-exercise-db dist/exercises.json> <movekit data/exercises.json>
1. https://github.com/yuhonas/free-exercise-db (Unlicense): names, muscles, instructions
2. https://github.com/movekit-dev/exercise-database (CC BY 4.0, MoveKit must be credited in the app): more machines, other names
Changes to MoveKit: only name, aliases, muscles and equipment are used, mapped to the terms of the first database. Exercises
that the first database already has only add their other names. IDs come from the source ids, so they stay the same on every rebuild.
"""
import json
import re
import sys
import uuid

MUSCLES = {"Core": "Abdominals", "Trapezius": "Traps", "Lower Back": "Lower back", "Tibialis": "Calves"}
# First match wins: a bench or a box is only an extra.
EQUIPMENT = [
    ("Machine", "Machine"), ("Cable Machine", "Cable"), ("Barbell", "Barbell"), ("Dumbbell", "Dumbbell"), ("Kettlebell", "Kettlebells"),
    ("Band", "Bands"), ("Medicine Ball", "Medicine ball"), ("Stability Ball", "Exercise ball"), ("Foam Roller", "Foam roll"), ("Bodyweight", "Body only"),
]
# Common gym names that neither database knows. Only for the search.
ALIASES = {
    "Machine Chest Press": ["Chest Press"],
    "Incline Machine Chest Press": ["Incline Machine Bench Press"],
    "Machine Shoulder (Military) Press": ["Machine Shoulder Press"],
    "Leg Press": ["Sled Leg Press"],
    "Machine Neutral Row": ["Machine Row"],
    "Machine Triceps Extension": ["Tricep Extension"],
    "Triceps Pushdown": ["Tricep Pushdown"],
    "Cable Rope Overhead Triceps Extension": ["Cable Overhead Tricep Extension"],
    "Barbell Bench Press - Medium Grip": ["Supine Bench Press", "Flat Bench Press"],
    "Single-Leg Leg Extension": ["Single Leg Extension"],
    "Flat Bench Lying Leg Raise": ["Lying Leg Raise"],
    "Standing Calf Raises": ["Machine Calf Raise"],
}


def words(name):
    """Name without case, order, plural and punctuation, to find the same exercise under both spellings."""
    return " ".join(sorted(re.sub(r"s\b", "", re.sub(r"[^a-z0-9 ]", " ", name.lower().replace("'", ""))).split()))


def muscle(name, exercise):
    if name == "Back":
        return "Middle back" if re.search(r"\brows?\b", exercise.lower()) else "Lats"
    if name == "Glutes" and "abduct" in exercise.lower():
        return "Abductors"
    return MUSCLES.get(name, name)


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


out = [
    {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "free-exercise-db/" + x["id"])).upper(),
        "name": x["name"].strip(),
        "muscle": x["primaryMuscles"][0].capitalize(),
        "secondary": [m.capitalize() for m in x["secondaryMuscles"]],
        "equipment": (x["equipment"] or "other").capitalize(),
        "steps": [s.strip().replace("\u2014", ", ") for s in x["instructions"] if s.strip()],
    }
    for x in load(sys.argv[1])
]
known = {words(x["name"]): x for x in out}
for x in load(sys.argv[2])["exercises"]:
    names = [x["name"].strip(), *(a.strip() for a in x["aliases"] or [])]
    same = next((known[words(n)] for n in names if words(n) in known), None)
    if same:
        same["aliases"] = same.get("aliases", []) + names
        continue
    main, *more = [muscle(m, x["name"]) for m in x["primaryMuscles"]]
    item = {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "movekit/" + x["slug"])).upper(),
        "name": names[0],
        "muscle": main,
        "secondary": [m for m in dict.fromkeys(more + [muscle(m, x["name"]) for m in x["secondaryMuscles"]]) if m != main],
        "equipment": next((to for source, to in EQUIPMENT if source in x["equipment"]), "Other"),
        "steps": [],
        "aliases": names[1:],
        "since": 2,
    }
    out.append(item)
    known[words(item["name"])] = item

for name, more in ALIASES.items():
    item = next(x for x in out if x["name"] == name)
    item["aliases"] = item.get("aliases", []) + more
for x in out:
    seen = {words(x["name"])}
    x["aliases"] = [a for a in x.get("aliases", []) if not (words(a) in seen or seen.add(words(a)))]
    if not x["aliases"]:
        del x["aliases"]
out.sort(key=lambda x: x["name"].lower())
with open("src/exercises.json", "w", encoding="utf-8", newline="\n") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
print(len(out), "exercises,", sum("since" in x for x in out), "from MoveKit")
