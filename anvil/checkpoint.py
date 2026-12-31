"""The last valid state of a run: builds that passed the functional replay.

Decision 0021. A build that passes the replay is kept with its evidence. A
later attempt that breaks the product is discarded and the work continues
from the kept build, never from the broken one. The best kept build of the
run is what the gate, the panel and the human receive.
"""
from dataclasses import dataclass, field
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile


@dataclass
class Build:
    attempt: int
    round: int
    tree: dict
    documents: dict
    state: dict
    outcome_passed: bool = False
    inspected: bool = False
    score: tuple = (False, 0, 0)
    order: int = 0

    def rank(self):
        """The current round first, because it answers the latest findings.
        Then what independent checks said, before the builder's own inspection.
        The newest build wins a tie."""
        return (self.round, self.outcome_passed, self.score, self.inspected, self.order)

    def record(self):
        """What a recovered run needs, as JSON. The product is its own tree."""
        state = dict(self.state, overview=str(self.state["overview"]), rendered=None,
                     delta=sorted(self.state["delta"]), attempt_delta=sorted(self.state["attempt_delta"]))
        return dict(attempt=self.attempt, round=self.round, state=state, outcome_passed=self.outcome_passed,
                    inspected=self.inspected, score=list(self.score),
                    documents={name: None if data is None else data.decode("utf-8", "replace")
                               for name, data in self.documents.items()})


@dataclass
class Builds:
    """Content snapshots of the product, stored outside the project."""
    project: Path
    extra: tuple = ()  # built output that git may ignore, such as the served folder
    kept: list = field(default_factory=list)

    def __post_init__(self):
        self.project = Path(self.project).resolve()
        self._storage = tempfile.TemporaryDirectory(prefix="anvil-builds-", ignore_cleanup_errors=True)
        self._blobs = Path(self._storage.name)
        self._touched = set()

    # What the project holds now

    def _names(self):
        names = set()
        try:
            listed = subprocess.run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
                                    cwd=self.project, capture_output=True, timeout=60)
            if listed.returncode == 0:
                names = {n for n in listed.stdout.decode("utf-8", "surrogateescape").split("\0") if n}
            else:
                names = self._walk(self.project)
        except (OSError, subprocess.SubprocessError):
            names = self._walk(self.project)
        for folder in self.extra:
            path = self.project / folder
            if path.is_dir() and path.resolve() != self.project and path.resolve().is_relative_to(self.project):
                names |= self._walk(path)
        return {n for n in names if Path(n).parts[:1] not in (("runs",), (".git",))}

    def _walk(self, top):
        found = set()
        for folder, dirs, files in os.walk(top, followlinks=False):
            linked = [d for d in dirs if os.path.islink(os.path.join(folder, d))]
            dirs[:] = [d for d in dirs if d != ".git" and d not in linked]
            found.update(os.path.relpath(os.path.join(folder, n), self.project) for n in [*files, *linked])
        return found

    def snapshot(self):
        """Map each product path to its content, mode or link target."""
        tree = {}
        for name in self._names():
            path = self.project / name
            if path.is_symlink():
                tree[name] = ("link", os.readlink(path), 0)
            elif path.is_file():
                data = path.read_bytes()
                digest = hashlib.sha256(data).hexdigest()
                blob = self._blobs / digest
                if not blob.exists():
                    blob.write_bytes(data)
                tree[name] = ("file", digest, path.stat().st_mode & 0o777)
        return tree

    # Which of it the builder is responsible for

    def note_changes(self, before):
        """Record what an attempt touched, so a restore never reverts other stations."""
        now = self.snapshot()
        self._touched |= {n for n in before.keys() | now.keys() if before.get(n) != now.get(n)}
        return now

    def restore(self, tree):
        """Return every path the builder touched to its content in tree."""
        now = self.snapshot()
        changed = sorted(n for n in self._touched if now.get(n) != tree.get(n))
        for name in changed:
            path = self.project / name
            if name in now and (path.is_symlink() or path.is_file()):
                path.unlink()
                self._prune(path.parent)
        for name in changed:
            if name not in tree:
                continue
            kind, value, mode = tree[name]
            path = self.project / name
            if path.is_dir() and not path.is_symlink():
                shutil.rmtree(path)
            path.parent.mkdir(parents=True, exist_ok=True)
            if path.parent.resolve() != path.parent:
                raise ValueError(f"unsafe path while restoring {name}")
            if kind == "link":
                path.symlink_to(value)
                continue
            data = (self._blobs / value).read_bytes()
            if hashlib.sha256(data).hexdigest() != value:
                raise ValueError(f"kept build content changed for {name}")
            path.write_bytes(data)
            path.chmod(mode)
        left = self.snapshot()
        if any(left.get(n) != tree.get(n) for n in changed):
            raise ValueError("the kept build could not be restored exactly")
        return changed

    def _prune(self, folder):
        while folder != self.project and folder.is_dir() and not any(folder.iterdir()):
            folder.rmdir()
            folder = folder.parent

    # The builds worth returning to

    def keep(self, attempt, round_, tree, documents, state):
        saved = {str(path): path.read_bytes() if path.is_file() and not path.is_symlink() else None
                 for path in documents}
        build = Build(attempt, round_, tree, saved, state, order=len(self.kept))
        self.kept.append(build)
        return build

    def adopt(self, record, tree):
        """The build a recovered run starts from, rebuilt from its record."""
        state = dict(record["state"], overview=Path(record["state"]["overview"]))
        build = Build(record["attempt"], record["round"], tree,
                      {name: None if text is None else text.encode("utf-8")
                       for name, text in record["documents"].items()}, state,
                      record["outcome_passed"], record["inspected"], tuple(record["score"]), len(self.kept))
        self.kept.append(build)
        return build

    def last(self):
        return self.kept[-1] if self.kept else None

    def best(self):
        return max(self.kept, key=Build.rank, default=None)

    def forget(self):
        """The contract changed, so earlier builds were verified against another one."""
        self.kept.clear()

    def reinstate(self, build):
        """Put a kept build and its own reports back."""
        changed = self.restore(build.tree)
        for name, data in build.documents.items():
            path = Path(name)
            path.unlink(missing_ok=True)
            if data is not None:
                path.write_bytes(data)
        return changed


def outcome_score(record):
    """Private checks, passed observations and mean visual score, for ranking only."""
    states = [state for item in (record or {}).get("observations", [])
              for state in (item.get("visual") or {}).get("states", [])]
    values = [value for state in states for value in state.get("scores", {}).values()]
    matches = sum(bool(item.get("match")) for item in (record or {}).get("observations", []))
    return ((record or {}).get("holdouts") == "pass", matches + sum(bool(state.get("passed")) for state in states),
            round(sum(values) / len(values), 4) if values else 0)
