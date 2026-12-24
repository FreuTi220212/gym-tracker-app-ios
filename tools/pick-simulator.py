"""Read `simctl list devices available -j` and print the id of an iPhone on the newest iOS."""
import json
import sys

devices = json.load(sys.stdin)["devices"]
phones = {k: [d for d in v if "iPhone" in d["name"]] for k, v in devices.items() if "iOS-" in k}
newest = max((k for k in phones if phones[k]), key=lambda k: [int(n) for n in k.split("iOS-")[1].split("-")])
print(phones[newest][0]["udid"])
