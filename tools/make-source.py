"""Print the SideStore source (apps.json), so SideStore can offer updates by itself."""
import datetime
import json
import os
import sys

version, build, repo, ipa = sys.argv[1:]
print(json.dumps({
    "name": "Gym Tracker",
    "identifier": "com.freuti.gymtracker.source",
    "apps": [{
        "name": "Gym",
        "bundleIdentifier": "com.freuti.gymtracker",
        "developerName": repo.split("/")[0],
        "localizedDescription": "Gym log with unlimited templates and separate setups per gym.",
        "iconURL": f"https://raw.githubusercontent.com/{repo}/main/App/Assets.xcassets/AppIcon.appiconset/icon.png",
        "tintColor": "D70015",
        "versions": [{
            "version": version,
            "buildVersion": build,
            "date": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "localizedDescription": f"Version {version}",
            "downloadURL": f"https://github.com/{repo}/releases/download/v{version}/GymTracker.ipa",
            "size": os.path.getsize(ipa),
            "minOSVersion": "17.0",
        }],
        "appPermissions": {"entitlements": [], "privacy": {}},
    }],
    "news": [],
}, indent=2))
