"""Rebuild the content layer of the last successful Pages artifact, or fall back."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
import zipfile


def require(ok):
    if not ok:
        raise ValueError("Invalid Pages baseline")


def restore(archive, digest, target):
    with archive.open("rb") as src:
        require("sha256:" + hashlib.file_digest(src, "sha256").hexdigest() == digest)
    with zipfile.ZipFile(archive) as z:
        require(z.namelist() == ["artifact.tar"])
        require(z.getinfo("artifact.tar").file_size <= 1024**3)
        with z.open("artifact.tar") as src, tarfile.open(fileobj=src, mode="r|") as tar:
            for member in tar:
                path = Path(member.name)
                require(not path.is_absolute() and ".." not in path.parts)
                if member.isdir():
                    continue
                require(member.isfile() and path.parts and not any(p.startswith(".") for p in path.parts))
                dest = target / path
                dest.parent.mkdir(parents=True, exist_ok=True)
                with tar.extractfile(member) as data, dest.open("xb") as output:
                    shutil.copyfileobj(data, output)
    for name in ("index.html", "section.html", "sitemap.xml", "data/papers.json"):
        require((target / name).is_file())


def build():
    run, sha = os.environ["BASE_RUN"], os.environ["BASE_SHA"]
    require(run.isdigit() and re.fullmatch("[a-f0-9]{40}", sha))
    api = "repos/" + os.environ["GITHUB_REPOSITORY"] + "/actions/"
    listing = subprocess.check_output(["gh", "api", api + "runs/" + run + "/artifacts"], timeout=6)
    artifact, = [a for a in json.loads(listing)["artifacts"]
                 if not a["expired"] and a["name"] == "website-" + sha]
    require(artifact["workflow_run"]["head_sha"] == sha and type(artifact["id"]) is int)
    require(0 < artifact["size_in_bytes"] <= 512 * 1024**2)
    with tempfile.TemporaryDirectory(dir=".") as tmp:
        archive, target = Path(tmp) / "site.zip", Path(tmp) / "site"
        with archive.open("wb") as out:
            subprocess.run(["gh", "api", api + f"artifacts/{artifact['id']}/zip"],
                           stdout=out, check=True, timeout=12)
        restore(archive, artifact["digest"], target)
        # The snapshot check rules out code changes, deletions and non-regular files.
        # Copy the complete live data set so successive saves cannot lose changes.
        for src in [*Path("data").glob("*.json"), Path("scholar-metrics.json"),
                    *(p for p in Path("covers").glob("*") if re.fullmatch(r"[A-Za-z0-9_-]+\.(?:webp|jpe?g|png)", p.name))]:
            if src.is_file() and not src.is_symlink() and not src.name.startswith("."):
                dest = target / src
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dest)
        target.rename("_site")


if __name__ == "__main__":
    try:
        build()
    except Exception as exc:
        print("Using full Jekyll build:", type(exc).__name__)
    else:
        print("Restored verified static pages and refreshed content.")
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            print("ready=true", file=output)
