"""Check the complete deployed tree against the reviewed release manifest."""
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "docs/slot-tankyu"
MANIFEST = Path(__file__).with_name("release.json")


def fail(message):
    raise SystemExit(message)


def main():
    editorial_dir = MANIFEST.parent
    forbidden = [name for name in ("data", "pages", "templates") if (editorial_dir / name).exists()]
    forbidden += [path.name for path in editorial_dir.glob("*.py") if path.name != Path(__file__).name]
    if forbidden:
        fail("Editorial sources belong in the source repository: " + ", ".join(sorted(forbidden)))
    release = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if release.get("source_repository") != "nick-shu3/slot-tankyu":
        fail("Unexpected Slot Tankyu source repository.")
    if not re.fullmatch(r"[0-9a-f]{40}", release.get("source_commit", "")):
        fail("Missing or invalid source commit.")
    expected = release.get("files")
    if not isinstance(expected, dict) or "docs/slot-tankyu/index.html" not in expected:
        fail("Missing release file list or homepage.")
    actual = {}
    if PUBLIC.resolve() != PUBLIC:
        fail("Unexpected symlink in release directory.")
    for path in sorted(PUBLIC.rglob("*")):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            fail(f"Unexpected file type: {path.relative_to(ROOT)}")
        if path.is_file():
            actual[path.relative_to(ROOT).as_posix()] = sha256(path.read_bytes()).hexdigest()
    if actual != expected:
        mismatches = sorted(key for key in actual.keys() | expected.keys() if actual.get(key) != expected.get(key))
        fail("Release manifest mismatch:\n" + "\n".join(mismatches))
    print(f"PASS: {len(actual)} Slot Tankyu deployment files match the release manifest")


if __name__ == "__main__":
    main()
