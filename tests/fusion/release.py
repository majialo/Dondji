"""Run from repository root with python -m unittest discover -s tests/fusion -p release.py."""
import unittest
from unittest.mock import patch

from tools import fusion_release as release


class ReleaseTests(unittest.TestCase):
    def test_versions(self):
        self.assertGreater(release.number("Dev0.5.10"), release.number("Dev0.5.9"))
        with self.assertRaises(ValueError):
            release.number("Dev0.5.100")

    def test_stale_release(self):
        old = release.INDEX.read_text()
        version = release.parse(old)[0][0]
        row = next(line for line in old.splitlines() if line.startswith(f"| {version} |"))
        future = "Dev99.9.9"
        newer = old.replace(row, row.replace(version, future) + "\n" + row)
        newer = newer.replace(f"## {version}", f"## {future}\n\nTest\n\n## {version}", 1)
        real_git = release.git

        def fixture(*args, **kwargs):
            if args == ("show", "HEAD:firmware/README.md"):
                return newer
            return real_git(*args, **kwargs)

        with patch.object(release, "git", side_effect=fixture):
            with self.assertRaisesRegex(ValueError, "older than dev"):
                release.check("HEAD")


if __name__ == "__main__":
    unittest.main()
