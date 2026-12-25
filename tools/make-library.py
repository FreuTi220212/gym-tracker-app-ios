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
    "Machine Triceps Extension": ["Tricep Extension"],
    "Triceps Pushdown": ["Tricep Pushdown"],
    "Barbell Bench Press - Medium Grip": ["Supine Bench Press", "Flat Bench Press"],
    "Single-Leg Leg Extension": ["Single Leg Extension"],
    "Standing Calf Raises": ["Machine Calf Raise"],
    "Machine Pec Fly": ["Chest Fly"],
    "Machine Neutral Row": ["Seated Row (Machine)", "Machine Row"],
    "Lying Leg Curls": ["Lying Leg Curl (Machine)"],
    "Machine Hip Adduction": ["Hip Adductor (Machine)"],
    "Machine Hip Abduction": ["Hip Abductor (Machine)"],
    "Cable Bar Pushdown": ["Triceps Pushdown (Cable - Straight Bar)"],
    "Cable Rope Overhead Triceps Extension": ["Cable Overhead Tricep Extension", "Triceps Extension (Cable)"],
    "Standing Dumbbell Reverse Curl": ["Reverse Curl (Dumbbell)", "Reverse DB Curl"],
    "Seated Dumbbell Curl": ["Seated Biceps Curl"],
    "Dip Machine": ["Triceps Dip Machine"],
    "Assisted Dip Machine": ["Triceps Dip (Assisted)"],
    "Flat Bench Lying Leg Raise": ["Lying Leg Raise", "Flat Leg Raise"],
    "Standing Biceps Cable Curl": ["Bicep Curl (Cable)"],
    "Standing Palms-Up Barbell Behind The Back Wrist Curl": ["Behind the Back Forearm Curl"],
    "Side Leg Raises": ["Lying Hip Abduction", "Lying Abductor Raise"],
    "Dumbbell Seated Overhead Tricep Extension": ["Single Arm Overhead Triceps Extension"],
}
# Cardio of both databases that is still counted in reps. All other cardio is logged as distance and time.
REPS = {"Burpees", "Burpee", "Jumping Jacks", "Jumping Jack", "Mountain Climber", "Squat Thrusts", "Suspension Burpee"}
# In neither database: name, muscle, secondary, equipment, other names, library version.
OWN = [
    ("Machine Overhead Triceps Extension", "Triceps", [], "Machine", ["Triceps Overhead Machine"], 3),
    ("Machine Lat Pulldown", "Lats", ["Biceps", "Middle back"], "Machine", ["Lat Pulldown (Machine)", "Plate Loaded Lat Pulldown"], 3),
    ("Captain's Chair Leg Raise", "Abdominals", [], "Other", ["Leg Raise (Captain's Chair)"], 3),
    ("Lying Hip Adduction", "Adductors", [], "Body only", ["Lying Adductor Raise", "Side-Lying Hip Adduction"], 3),
    ("Reverse Grip Concentration Curl", "Biceps", ["Forearms"], "Dumbbell", [], 3),
]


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


cardio = set()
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
cardio.update(x["name"].strip() for x in load(sys.argv[1]) if x["category"] == "cardio")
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
    if "Cardio" in (x["movementPattern"] or []):
        cardio.add(item["name"])
    known[words(item["name"])] = item

for name, main, secondary, equipment, more, since in OWN:
    assert words(name) not in known, name
    out.append({
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "own/" + name)).upper(), "name": name, "muscle": main, "secondary": secondary,
        "equipment": equipment, "steps": [], "aliases": more, "since": since,
    })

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
with open("src/cardio.ts", "w", encoding="utf-8", newline="\n") as f:
    rows = "".join(f"  '{x['id']}', // {x['name']}\n" for x in out if x["name"] in cardio - REPS)
    f.write("/** Made by tools/make-library.py: library exercises that are logged as distance and time. */\n")
    f.write("export const CARDIO = new Set([\n" + rows + "]);\n")
print(len(out), "exercises,", sum(x.get("since") == 2 for x in out), "from MoveKit,", len(OWN), "own")
