#!/usr/bin/env python3
"""Read-only verification of an ANML21 backup ZIP; never extracts or writes website files."""
import argparse
import hashlib
import json
import re
import stat
import subprocess
import sys
import zipfile
from pathlib import PurePosixPath

DATA_FILES = ("papers", "patents", "international-conferences", "local-conferences",
              "books", "members", "professor", "news", "gallery", "seminars")
REQUIRED = {"index.html", "section.html", "admin.html", "auth-worker.js",
            "site-content.js", "content.js",
            *("data/" + name + ".json" for name in DATA_FILES)}

def git(*args):
    return subprocess.check_output(["git", *args])

def inspect_archive(archive):
    entries = {}
    seen = set()
    for entry in archive.infolist():
        name = entry.filename.rstrip("/")
        parts = name.split("/")
        if (not name or name.startswith("/") or "\\" in name or
                any(part in ("", ".", "..") or ":" in part for part in parts)):
            raise ValueError("Unsafe ZIP path: " + entry.filename)
        if name in seen:
            raise ValueError("Duplicate ZIP entry: " + name)
        seen.add(name)
        if stat.S_ISLNK(entry.external_attr >> 16):
            raise ValueError("Unexpected symbolic link: " + name)
        if not entry.is_dir():
            entries[name] = entry
    # GitHub API zipballs use a repository/commit prefix; Git archive uses
    # ANML21/. Accept a flat ZIP as well, never an arbitrary nested structure.
    if not REQUIRED.issubset(entries):
        roots = {name.split("/")[0] for name in entries}
        if len(roots) != 1 or any("/" not in name for name in entries):
            raise ValueError("Archive is not a single ANML21 website snapshot")
        entries = {name.split("/", 1)[1]: info for name, info in entries.items()}
    missing = REQUIRED - entries.keys()
    if missing:
        raise ValueError("Missing website files: " + ", ".join(sorted(missing)))
    # Old snapshots used inline admin code. Modular snapshots must also include
    # their release assets and editable sources, even without --commit.
    admin = archive.read(entries["admin.html"]).decode("utf-8")
    assets = set(re.findall(r'(?:src|href)="(/admin-code/[^"]+)"', admin))
    if assets:
        needed = {asset.lstrip("/") for asset in assets}
        needed.add("scripts/build-admin.cjs")
        missing_assets = needed - entries.keys()
        if missing_assets:
            raise ValueError("Missing admin release files: " + ", ".join(sorted(missing_assets)))
        for kind, ext in (("js", ".js"), ("css", ".css")):
            if not any(name.startswith("admin-src/" + kind + "/") and name.endswith(ext)
                       for name in entries):
                raise ValueError("Missing admin source units: " + kind)
    if not any(name.startswith("covers/") for name in entries):
        raise ValueError("Missing covers/ images")
    for name in DATA_FILES:
        data = json.loads(archive.read(entries["data/" + name + ".json"]))
        if not isinstance(data, dict if name in ("members", "professor") else list):
            raise ValueError("Unexpected JSON structure: " + name)
    broken = archive.testzip()
    if broken:
        raise ValueError("ZIP CRC check failed: " + broken)
    return entries

def verify_commit(archive, entries, commit):
    sha = git("rev-parse", "--verify", commit + "^{commit}").decode().strip()
    expected = {}
    for record in git("ls-tree", "-r", "-z", "--full-tree", sha).split(b"\0"):
        if not record:
            continue
        header, name = record.split(b"\t", 1)
        mode, kind, oid = header.decode().split()
        if kind != "blob" or mode not in ("100644", "100755"):
            raise ValueError("Unsupported Git entry: " + name.decode())
        expected[name.decode()] = oid
    missing, extra = expected.keys() - entries.keys(), entries.keys() - expected.keys()
    if missing or extra:
        raise ValueError("Git file set mismatch; missing: " + str(sorted(missing)[:10]) +
                         "; extra: " + str(sorted(extra)[:10]))
    for name, oid in expected.items():
        info = entries[name]
        h = hashlib.sha1()
        h.update(("blob " + str(info.file_size) + "\0").encode())
        with archive.open(info) as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                h.update(chunk)
        if h.hexdigest() != oid:
            raise ValueError("Git blob mismatch: " + name)
    return sha

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", help="Downloaded backup ZIP")
    parser.add_argument("--commit", help="Expected Git commit (run inside the corresponding repository)")
    args = parser.parse_args()
    try:
        with zipfile.ZipFile(args.zip) as archive:
            entries = inspect_archive(archive)
            print("PASS: ZIP CRC, required files, JSON structure; " + str(len(entries)) + " files.")
            if args.commit:
                sha = verify_commit(archive, entries, args.commit)
                print("PASS: every archived file matches Git commit " + sha)
            else:
                print("NOTE: exact commit comparison not performed; use --commit with the original commit.")
    except (OSError, ValueError, zipfile.BadZipFile, subprocess.CalledProcessError, RuntimeError) as exc:
        print("FAIL: " + str(exc), file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
