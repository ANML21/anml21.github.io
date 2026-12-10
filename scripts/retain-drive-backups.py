#!/usr/bin/env python3
"""Retain 12 verified GitHub backup points, only in the dedicated rclone folder."""
import argparse
import datetime as dt
import json
import re
import subprocess
from collections import Counter

ROOT = "anml:ANML21-Backups-GitHub"
KEEP = 12
SHA = re.compile(r"[0-9a-f]{40}")
FOLDER = re.compile(r"(\d{4}-\d{2}-\d{2})_([0-9a-f]{12})")
MARKER = re.compile(r"complete-([0-9a-f]{40})\.txt")
FILES = {"website.zip", "main-history.bundle", "manifest.txt", "SHA256SUMS"}


class Drive:
    def __init__(self, config):
        self.config = config

    def run(self, *args):
        return subprocess.check_output(
            ["rclone", "--config", self.config, "--drive-use-trash=true", *args]
        )

    def list(self, path):
        items = json.loads(self.run("lsjson", path))
        if not isinstance(items, list):
            raise ValueError("Unexpected Drive listing")
        return items

    def read(self, path):
        return self.run("cat", path).decode("utf-8")

    def trash_file(self, path):
        self.run("deletefile", path)

    def remove_empty(self, path):
        self.run("rmdir", path)


def signature(entries):
    return sorted((e["Name"], e.get("ID"), e["Size"], e.get("ModTime"))
                  for e in entries)


def inspect_point(drive, folder):
    match = FOLDER.fullmatch(folder)
    if not match:
        return None
    try:
        day = dt.date.fromisoformat(match[1])
    except ValueError:
        return None
    path = ROOT + "/" + folder
    items = drive.list(path)
    names = [e["Name"] for e in items]
    markers = [n for n in names if MARKER.fullmatch(n)]
    if len(markers) != 1 or len(names) != len(set(names)):
        return None
    marker = markers[0]
    sha = MARKER.fullmatch(marker)[1]
    if (not sha.startswith(match[2]) or set(names) != FILES | {marker}
            or any(e.get("IsDir") is not False or
                   type(e.get("Size")) is not int or e["Size"] <= 0
                   or e.get("Path") != e["Name"] for e in items)):
        return None
    marker_meta = next(e for e in items if e["Name"] == marker)
    manifest_meta = next(e for e in items if e["Name"] == "manifest.txt")
    if marker_meta["Size"] not in (40, 41) or manifest_meta["Size"] > 8192:
        return None
    if drive.read(path + "/" + marker).strip() != sha:
        return None
    manifest = drive.read(path + "/manifest.txt").splitlines()
    if ("Repository: ANML21/anml21.github.io" not in manifest
            or "Branch: main" not in manifest or "Commit: " + sha not in manifest
            or "Backup date (KST): " + match[1] not in manifest):
        return None
    try:
        stamp = dt.datetime.fromisoformat(marker_meta["ModTime"].replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            return None
    except (KeyError, TypeError, ValueError, AttributeError):
        return None
    return {"folder": folder, "sha": sha, "marker": marker,
            "sort": (day, stamp, folder), "signature": signature(items)}


def inventory(drive):
    items = drive.list(ROOT)
    counts = Counter(e["Name"] for e in items)
    if any(n != 1 for n in counts.values()):
        raise ValueError("Ambiguous duplicate names in dedicated backup folder")
    points = []
    for item in items:
        name = item["Name"]
        if item.get("IsDir") is True and FOLDER.fullmatch(name):
            point = inspect_point(drive, name)
            if point:
                points.append(point)
            else:
                print("Preserving unrecognized or incomplete folder: " + name)
    return points


def retention(drive, current_folder, current_sha):
    if not FOLDER.fullmatch(current_folder) or not SHA.fullmatch(current_sha):
        raise ValueError("Invalid current recovery point")
    points = inventory(drive)
    current = [p for p in points if p["folder"] == current_folder and p["sha"] == current_sha]
    if len(current) != 1:
        raise ValueError("Current verified recovery point is missing or ambiguous; no pruning")
    others = sorted((p for p in points if p is not current[0]),
                    key=lambda p: p["sort"], reverse=True)
    keep = [current[0], *others[:KEEP - 1]]
    remove = others[KEEP - 1:]
    # Check all planned removals before modifying anything. Only these exact
    # five known files may be sent to trash; never purge a folder recursively.
    for point in remove:
        if inspect_point(drive, point["folder"]) != point:
            raise ValueError("Backup changed during retention planning; no pruning")
    if inspect_point(drive, current_folder) != current[0]:
        raise ValueError("Current recovery point changed; no pruning")
    for point in remove:
        if inspect_point(drive, point["folder"]) != point:
            raise ValueError("Backup changed; stop retention")
        path = ROOT + "/" + point["folder"]
        # Remove the marker first so partial cleanup cannot look recoverable.
        for name in [point["marker"], *sorted(FILES)]:
            drive.trash_file(path + "/" + name)
        drive.remove_empty(path)
        print("Moved old verified backup to Drive trash: " + point["folder"])
    print(f"Retention: {len(keep)} recognized recovery point(s) kept, "
          f"{len(remove)} old point(s) moved to trash. Other folders untouched.")


def self_test():
    class Fake:
        def __init__(self):
            self.folders = {}
            self.deleted = []
            self.duplicate = False

        def add(self, day, n, extra=False, bad_marker=False):
            sha = f"{n:040x}"
            # Distinct prefix for test data.
            sha = f"{n:012x}" + sha[12:]
            name = day + "_" + sha[:12]
            marker = "complete-" + sha + ".txt"
            files = {key: "archive" for key in FILES}
            files[marker] = "wrong" if bad_marker else sha + "\n"
            files["manifest.txt"] = ("Repository: ANML21/anml21.github.io\n"
                                     "Branch: main\nCommit: " + sha +
                                     "\nBackup date (KST): " + day + "\n")
            if extra:
                files["do-not-delete.txt"] = "preserve"
            self.folders[name] = files
            return name, sha

        def list(self, path):
            if path == ROOT:
                result = [{"Name": n, "IsDir": True} for n in self.folders]
                return result + result[:1] if self.duplicate else result
            name = path.removeprefix(ROOT + "/")
            return [{"Name": n, "Path": n, "IsDir": False, "Size": len(v),
                     "ID": name + "/" + n, "ModTime": "2026-12-01T00:00:00Z"}
                    for n, v in self.folders[name].items()]

        def read(self, path):
            folder, name = path.removeprefix(ROOT + "/").split("/")
            return self.folders[folder][name]

        def trash_file(self, path):
            folder, name = path.removeprefix(ROOT + "/").split("/")
            self.deleted.append((folder, name))
            del self.folders[folder][name]

        def remove_empty(self, path):
            folder = path.removeprefix(ROOT + "/")
            assert not self.folders[folder]
            del self.folders[folder]

    d = Fake()
    points = [d.add(f"2026-11-{n:02}", n) for n in range(1, 15)]
    extra, _ = d.add("2026-10-01", 70, extra=True)
    incomplete, _ = d.add("2026-10-02", 71, bad_marker=True)
    d.folders["unrelated"] = {"keep": "yes"}
    try:
        retention(d, points[-1][0], "f" * 40)
        raise AssertionError("must refuse missing current marker")
    except ValueError:
        assert not d.deleted
    d.duplicate = True
    try:
        retention(d, *points[-1])
        raise AssertionError("must refuse duplicate names")
    except ValueError:
        assert not d.deleted
    d.duplicate = False
    retention(d, *points[-1])
    assert len(d.deleted) == 10
    assert {folder for folder, _ in d.deleted} == {p[0] for p in points[:2]}
    assert d.deleted[0][1].startswith("complete-")
    assert all(p[0] in d.folders for p in points[2:])
    assert all(n in d.folders for n in [extra, incomplete, "unrelated"])
    retention(d, *points[-1])
    assert len(d.deleted) == 10
    # Protect the just-verified point even if its date is older than the others.
    d2 = Fake()
    p2 = [d2.add(f"2026-11-{n:02}", n) for n in range(1, 15)]
    retention(d2, *p2[0])
    assert p2[0][0] in d2.folders and p2[-1][0] in d2.folders
    assert len(d2.folders) == KEEP
    print("Retention self-test passed: current protected; incomplete, ambiguous and unrelated data preserved.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--config")
    parser.add_argument("--current-folder")
    parser.add_argument("--current-sha")
    args = parser.parse_args()
    if args.test:
        self_test()
    else:
        if not all([args.config, args.current_folder, args.current_sha]):
            parser.error("config, current-folder and current-sha are required")
        retention(Drive(args.config), args.current_folder, args.current_sha)
