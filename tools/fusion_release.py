"""Fusion branch allocation, reproducible build and Markdown release checks."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
INDEX = Path("firmware/README.md")
PRESET = "CMakePresets.json"
HEADER = "| Version | File | SHA-256 | Commit | Date | Models |"
RULE = "|---|---|---|---|---|---|"
TAGS = "refs/tags/fusion-reserved/"
MODELS = "UV-K1, UV-K5(8)/K6 V3"
INTRO = ("README.md", "README.zh.md", "README.en.md")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def git(*args, **kwargs):
    return subprocess.check_output(["git", *args], text=True, **kwargs).strip()


def number(version):
    require(re.fullmatch(r"Dev(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){1,2}", version, re.ASCII)
            and len(version) <= 9, f"Invalid or oversized CPS version {version}")
    v = tuple(map(int, version[3:].split(".")))
    require(len(v) == 3 or version in ("Dev0.4", "Dev0.5"), "Missing patch number")
    return v if len(v) == 3 else (*v, 0)


def preset(data):
    return next(p for p in json.loads(data)["configurePresets"]
                if p["name"] == "Fusion")["cacheVariables"]["VERSION_STRING_2"]


def parse(data):
    lines = data.splitlines()
    start = lines.index(HEADER)
    require(lines.count(HEADER) == 1 and lines[start+1] == RULE, "Invalid table header")
    rows = []
    for line in lines[start+2:]:
        if not line:
            break
        cells = line.split(" | ")
        require(len(cells) == 6 and line.startswith("| ") and line.endswith(" |"), line)
        version, filename, digest, commit, date, models = line[2:-2].split(" | ")
        require(filename == f"Fusion-{version}.bin" and models.strip()
                and re.fullmatch("[0-9a-f]{64}", digest)
                and re.fullmatch("[0-9a-f]{40}", commit)
                and datetime.date.fromisoformat(date).isoformat() == date, line)
        key = number(version)
        require(not rows or key < number(rows[-1][0]), "Duplicate or descending release")
        rows.append((version, filename, digest, commit, date, models))
    require(rows and [r[0] for r in rows] == re.findall(r"^## (.+)$", data, re.M),
            "Section order must match index")
    return rows


def create_branch(slug):
    require(re.fullmatch("[a-z0-9][a-z0-9-]*", slug), "Invalid feature name")
    branch = "feature/fusion-" + slug
    ref = "refs/heads/" + branch
    require(not git("branch", "--list", branch), "Local branch already exists")
    for _ in range(8):
        git("fetch", "--no-tags", "origin", "refs/heads/dev")
        base = git("rev-parse", "FETCH_HEAD")
        data = git("show", base + ":" + PRESET)
        previous = preset(data)
        major, minor, patch = number(previous)
        remote = git("ls-remote", "origin", ref, TAGS + "*")
        for line in remote.splitlines():
            name = line.split()[1]
            require(name != ref, "Remote feature branch already exists")
            a, b, c = number(name.removeprefix(TAGS))
            if (a, b) == (major, minor):
                patch = max(patch, c)
        version = f"Dev{major}.{minor}.{patch+1}"
        number(version)
        # Prepare a candidate without changing the developer's index on collision.
        old = f'"VERSION_STRING_2": "{previous}"'
        require(data.count(old) == 1, "Ambiguous Fusion preset")
        data = data.replace(old, f'"VERSION_STRING_2": "{version}"') + "\n"
        with tempfile.TemporaryDirectory() as tmp:
            env = dict(os.environ, GIT_INDEX_FILE=str(Path(tmp) / "index"))
            git("read-tree", base, env=env)
            blob = git("hash-object", "-w", "--stdin", input=data)
            git("update-index", "--add", "--cacheinfo", "100644", blob, PRESET, env=env)
            tree = git("write-tree", env=env)
            commit = git("commit-tree", tree, "-p", base, "-m", f"Reserve {version} for {branch}")
        tag = TAGS + version
        result = subprocess.run(["git", "push", "--atomic", "--force-with-lease=" + ref + ":",
                                 "--force-with-lease=" + tag + ":", "origin",
                                 commit + ":" + ref, commit + ":" + tag])
        if not result.returncode:
            git("switch", "-c", branch, commit)
            return
        require(git("ls-remote", "origin", tag), "Push failed before reservation")
    raise ValueError("Too many concurrent reservations")


def identify(data, version, commit):
    for marker in (f"F4HWN {version}\0", f"UV-K5 Firmware, EGZUMER+F4HWN {version}\r\n\0"):
        require(marker.encode() in data, f"Version mismatch in {version}")
    if len(version.split(".")) == 3:
        require(commit[:8].encode() in data, "About build ID mismatch")


def check(base=None):
    data = INDEX.read_text()
    rows = parse(data)
    files = {p.name for p in INDEX.parent.iterdir()}
    require(files == {"README.md", *(r[1] for r in rows)}, "Unexpected release files")
    for version, filename, digest, commit, date, models in rows:
        binary = INDEX.with_name(filename).read_bytes()
        require(hashlib.sha256(binary).hexdigest() == digest, filename)
        identify(binary, version, commit)
        require(preset(git("show", commit + ":" + PRESET)) == version, "Build preset mismatch")
        git("merge-base", "--is-ancestor", commit, "HEAD")
    latest = rows[0]
    require(preset(Path(PRESET).read_text()) == latest[0], "Unpublished preset")
    for path in INTRO:
        banner = Path(path).read_text().splitlines()[0]
        require(latest[0] in banner and "firmware/" + latest[1] in banner, path)
    if base:
        if not git("ls-tree", base, str(INDEX)):
            require(git("rev-parse", base) == "32bc413084f315d3fc1781be78244cd3af842e3c"
                    and latest[0] == "Dev0.5.1", "Missing base index")
            print("Verified initial import")
            return
        old = git("show", base + ":" + str(INDEX))
        previous = parse(old)
        require(number(latest[0]) >= number(previous[0][0]),
                "Release is older than dev. Rebase and allocate a new patch.")
        require(rows == previous or rows[1:] == previous,
                "Rebase onto current dev and preserve all releases")
        require(data.split("## " + previous[0][0] + "\n", 1)[1].strip() ==
                old.split("## " + previous[0][0] + "\n", 1)[1].strip(),
                "Historical notes changed")
        if rows != previous:
            git("merge-base", "--is-ancestor", base, latest[3])
        for row in previous:
            require(git("rev-parse", base + ":firmware/" + row[1]) ==
                    git("hash-object", "firmware/" + row[1]), "Historical BIN changed")
    print(f"Verified {len(rows)} releases through {latest[0]}")


def build(version, commit):
    stamp = git("show", "-s", "--format=%ct", commit)
    env = dict(os.environ, SOURCE_DATE_EPOCH=stamp)
    subprocess.run(["cmake", "--preset", "Fusion"], check=True, env=env)
    log = subprocess.check_output(["cmake", "--build", "--preset", "Fusion", "--clean-first"],
                                  text=True, env=env)
    data = Path("build/Fusion/Dondji.fusion.bin").read_bytes()
    identify(data, version, commit)
    flash, ram = [int(re.search(name + r":\s+(\d+) B", log)[1]) for name in ("FLASH", "RAM")]
    require(flash == len(data) and flash <= 120832 and ram <= 16384, "Unexpected linker size")
    digest = hashlib.sha256(data).hexdigest()
    date = datetime.datetime.fromtimestamp(int(stamp), datetime.timezone.utc).date()
    print(version, commit, date, flash, ram, digest)
    return data, flash, ram, digest, date


def publish(args, version, commit):
    data = INDEX.read_text()
    rows = parse(data)
    require(number(version) > number(rows[0][0]), "Version already published or older")
    for field in (args.notes, args.tests, args.compat):
        require(field.strip() and len(field.splitlines()) == 1, "Use one line per release field")
    binary, flash, ram, digest, date = build(version, commit)
    filename = f"Fusion-{version}.bin"
    row = f"| {version} | {filename} | {digest} | {commit} | {date} | {MODELS} |"
    section = (f"## {version}\n\n[下载 {filename}]({filename})\n\n"
               f"- {args.notes}\n- Flash {flash:,} B，静态 RAM {ram:,} B，BIN {len(binary):,} B。\n"
               f"- **测试**　{args.tests}\n- **兼容性**　{args.compat}\n\n")
    updated = data.replace(RULE + "\n", RULE + "\n" + row + "\n", 1)
    updated = updated.replace("\n## ", "\n" + section + "## ", 1)
    parse(updated)
    changes = {}
    for name in INTRO:
        path = Path(name)
        first, rest = path.read_text().split("\n", 1)
        require(rows[0][1] in first, "Unexpected project release link")
        changes[path] = first.replace(rows[0][0], version) + "\n" + rest
    with INDEX.with_name(filename).open("xb") as target:
        target.write(binary)
    for path, contents in changes.items():
        path.write_text(contents)
    INDEX.write_text(updated)
    check()


def main():
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("branch").add_argument("slug")
    commands.add_parser("check").add_argument("--base")
    commands.add_parser("build")
    release = commands.add_parser("publish")
    for field in ("notes", "tests", "compat"):
        release.add_argument("--" + field, required=True)
    args = parser.parse_args()
    if args.command == "check":
        return check(args.base)
    require(not git("status", "--porcelain"), "Commit changes first")
    if args.command == "branch":
        return create_branch(args.slug)
    version = preset(Path(PRESET).read_text())
    number(version)
    commit = git("rev-parse", "HEAD")
    if args.command == "build":
        build(version, commit)
    else:
        publish(args, version, commit)


if __name__ == "__main__":
    main()
