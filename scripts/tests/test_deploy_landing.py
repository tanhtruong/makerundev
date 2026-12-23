import subprocess
from pathlib import Path

import pytest
from deploy_landing import deploy


def test_only_a_complete_landing_page_on_main_replaces_the_live_site(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", "/dev/null")
    repo = tmp_path / "source"
    repo.mkdir()
    state = tmp_path / "state"
    state.mkdir()
    live = state / "public" / "current"

    def git(*args: str) -> None:
        subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)

    def commit(path: str) -> None:
        git("add", path)
        git("commit", "-m", "update")

    git("init", "--initial-branch=main")
    git("config", "user.name", "Runner")
    git("config", "user.email", "runner@example.org")
    (repo / "README.md").write_text("private to the repository")
    commit("README.md")
    git("switch", "-c", "preview")
    page = repo / "apps" / "landing"
    (page / "assets").mkdir(parents=True)
    (page / "index.html").write_text('<img src="assets/run.webp">')
    (page / "assets/run.webp").write_bytes(b"first")
    (page / "assets/run.webp.json").write_text("image prompt")
    commit("apps/landing")
    deploy(str(repo), state)
    assert not live.exists()

    git("switch", "main")
    git("merge", "--ff-only", "preview")
    deploy(str(repo), state)
    assert (live / "assets/run.webp").read_bytes() == b"first"
    assert not (live / "README.md").exists()
    assert not (live / "assets/run.webp.json").exists()
    first = live.resolve()

    (repo / "README.md").write_text("unrelated change")
    commit("README.md")
    deploy(str(repo), state)
    assert live.resolve() == first

    (page / "assets/run.webp").unlink()
    commit("apps/landing")
    with pytest.raises(ValueError, match=r"run\.webp"):
        deploy(str(repo), state)
    assert (live / "assets/run.webp").read_bytes() == b"first"

    (page / "assets/run.webp").write_bytes(b"second")
    commit("apps/landing")
    deploy(str(repo), state)
    assert (live / "assets/run.webp").read_bytes() == b"second"
    assert (first / "assets/run.webp").read_bytes() == b"first"
