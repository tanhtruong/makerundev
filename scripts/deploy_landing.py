import re
import shutil
import subprocess
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit


class LocalLinks(HTMLParser):
    def __init__(self, root: Path) -> None:
        super().__init__()
        self.root = root

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name not in ("href", "src") or not value:
                continue
            url = urlsplit(value)
            if url.scheme or url.netloc or not url.path:
                continue
            target = Path(unquote(url.path).lstrip("/"))
            if ".." in target.parts or not (self.root / target).exists():
                raise ValueError(f"Missing landing page resource: {value}")


def git(repo: Path, *args: str) -> bytes:
    return subprocess.check_output(["git", *args], cwd=repo)


def stage_page(repo: Path, tree: str, stage: Path) -> None:
    for record in git(repo, "ls-tree", "-rz", tree).split(b"\0")[:-1]:
        metadata, path = record.split(b"\t", 1)
        mode, _, oid = metadata.split()
        file = Path(path.decode())
        if mode not in (b"100644", b"100755"):
            raise ValueError(f"Not a regular file: {file}")
        if any(part.startswith(".") for part in file.parts) or file.suffix == ".json":
            continue
        target = stage / file
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(git(repo, "cat-file", "blob", oid.decode("ascii")))

    html = (stage / "index.html").read_text(encoding="utf-8")
    if not html.strip():
        raise ValueError("Empty index.html")
    links = LocalLinks(stage)
    links.feed(html)
    links.close()
    stage.chmod(0o755)


def deploy(source: str, state: Path) -> None:
    repo = state / "repo.git"
    if not repo.exists():
        subprocess.run(["git", "init", "--quiet", "--bare", repo], check=True)

    git(repo, "fetch", "-q", "--no-tags", "--depth=1", source, "+refs/heads/main:refs/heads/main")
    public = state / "public"
    public.mkdir(exist_ok=True)
    live = public / "current"
    previous = live.readlink().name if live.is_symlink() else None
    entry = git(repo, "ls-tree", "refs/heads/main", "--", "apps/landing")
    if not entry:
        if previous in (None, "bootstrap"):
            return
        raise ValueError("Missing apps/landing on main")
    tree = entry.split()[2].decode("ascii")
    if tree == previous and live.is_dir():
        return

    release = public / tree
    if not release.exists():
        with TemporaryDirectory(dir=state) as directory:
            stage = Path(directory)
            stage_page(repo, tree, stage)
            stage.rename(release)

    switch = state / "next"
    switch.unlink(missing_ok=True)
    switch.symlink_to(tree)
    switch.replace(live)
    commit = git(repo, "rev-parse", "refs/heads/main").decode().strip()
    print(f"Published {tree} from main {commit}")
    for old in public.iterdir():
        if old.name not in (tree, previous) and re.fullmatch("[0-9a-f]{40}", old.name):
            shutil.rmtree(old)


if __name__ == "__main__":
    deploy("https://github.com/tanhtruong/makerundev.git", Path("/var/lib/makerun-landing"))
