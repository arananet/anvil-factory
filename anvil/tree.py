"""Snapshots of the project files as git objects. The index, the branch and runs/ are never touched."""
import os
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path


class Tree:
    def __init__(self, root):
        self.root = Path(root)

    def git(self, *args, index=None):
        env = dict(os.environ, GIT_INDEX_FILE=index) if index else None
        return subprocess.run(["git", *args], cwd=str(self.root), env=env, capture_output=True,
                              text=True, check=True).stdout.strip()

    @contextmanager
    def _index(self):
        with tempfile.TemporaryDirectory() as folder:
            yield str(Path(folder) / "index")

    def snapshot(self):
        """The id of the files as they are now, or None outside a git repository."""
        with self._index() as index:
            try:
                self.git("read-tree", "--empty", index=index)
                # Everything first and runs/ out afterwards: git refuses a pathspec
                # that names a folder .gitignore already excludes.
                self.git("add", "-A", index=index)
                self.git("rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", "runs", index=index)
                return self.git("write-tree", index=index)
            except (subprocess.CalledProcessError, OSError):
                return None

    def patch(self, before, after, names):
        return self.git("diff", "--no-ext-diff", before, after, "--", *sorted(names))

    def restore(self, saved, names=None):
        """Put the files back, all of them or only the named ones."""
        current = self.snapshot()
        if current == saved:
            return
        only = ["--", *sorted(names)] if names else []
        added = self.git("diff", "--name-only", "--no-renames", "--diff-filter=A", "-z", saved, current, *only)
        for name in filter(None, added.split("\0")):
            (self.root / name).unlink(missing_ok=True)
        with self._index() as index:
            self.git("read-tree", saved, index=index)
            if names is None:
                self.git("checkout-index", "-a", "-f", index=index)
            else:
                filed = set(self.git("ls-files", "-z", "--", *sorted(names), index=index).split("\0"))
                for name in sorted(filed - {""}):
                    self.git("checkout-index", "-f", "--", name, index=index)
