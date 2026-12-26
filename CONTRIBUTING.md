# Contributing to makerundev

Bug reports, file-format edge cases, metric ideas and code are all welcome.

## Pick a first contribution

Browse [unclaimed good first issues](https://github.com/tanhtruong/makerundev/issues?q=is%3Aissue%20is%3Aopen%20no%3Aassignee%20label%3A%22good%20first%20issue%22) for small, specified tasks or [help wanted](https://github.com/tanhtruong/makerundev/labels/help%20wanted) for work that needs more judgement. The [roadmap board](https://github.com/users/tanhtruong/projects/7) groups **Ready** work by release. The maintainer handles issues labelled [roadmap](https://github.com/tanhtruong/makerundev/labels/roadmap) and welcomes comments on them.

Check the issue for an existing claim or pull request. Leave a comment describing what you'll take on so others know it's covered. For a new idea, [open an issue](https://github.com/tanhtruong/makerundev/issues/new/choose) or [start a discussion](https://github.com/tanhtruong/makerundev/discussions) first.

## Fix a guide in your browser

For a prose-only change to a guide or README, open the file on GitHub, choose **Edit**, and let GitHub create a fork if needed. Preview the Markdown and follow the links you changed. Check any command you added against a synthetic file. Commit to a new branch in your fork and open a pull request against `tanhtruong/makerundev:main`.

Link the issue and say what you verified. For example, “Closes #123. I previewed the guide and followed the download link.” CI runs the full checks for you. No local development setup, app screenshots or release note are needed for prose alone.

A glossary definition also appears in the app. For a change to the meaning of a metric, see [Changing a metric](#changing-a-metric).

## Work on code locally

[Fork makerundev](https://github.com/tanhtruong/makerundev/fork) and replace `YOUR-USERNAME` with your GitHub login. You'll need [uv](https://docs.astral.sh/uv/) and Make.

```bash
git clone https://github.com/YOUR-USERNAME/makerundev.git
cd makerundev
git remote add upstream https://github.com/tanhtruong/makerundev.git
git switch -c fix/tcx-lap-times
uv sync --locked
make check
```

`make check` runs ruff, mypy (strict) and the Python suite. For the React app, [set up Node and pnpm](docs/frontend.md) and run `make sync-web` and `make build-web`.

For a UI change, use generated runs to keep your own routes private. After building the web app, choose an empty directory and use the same path for both commands.

```bash
make demo DATA_DIR=./data/demo-review
MAKERUNDEV_DATA_DIR=./data/demo-review make serve
```

Open [the local app](http://127.0.0.1:8000). If setup fails, open a draft pull request with the command and the relevant error, leaving out keys, paths to personal files and activity data. A maintainer can help reproduce it.

## Reporting a parsing bug

Start with the device, firmware, export path, what went wrong and what you expected. Those details can be enough to reproduce the problem with a generated recording.

If you choose to attach a FIT, GPX or TCX file, run `uvx makerundev anonymize FILE OUTPUT` first. It shifts recognised GPS positions but preserves the rest of the file, including times, heart rate and possible identifiers. Read the warnings and inspect the output before sharing. Leave the file out if you are unsure.

## Changing a metric

Metric definitions are part of the public contract. A change needs:

1. The definition updated in its file under `glossary/`, listed in `GLOSSARY.md`. The app shows the first paragraph of the entry as the metric's definition, so that paragraph stands on its own and, for an estimate, names the model.
2. A test in `packages/makerundev/tests/test_metrics.py` with hand-computed expected values, seen failing before the change.
3. A note in the pull request on how results shift for existing users.
4. An entry under `[Unreleased]` in `CHANGELOG.md` saying the same.

Naming follows three rules:

- A metric that comes from one model is named after it, such as VDOT or critical speed, not after the physiological quantity the model estimates.
- An estimated value never shares a name or a column with a measured one.
- A generically named metric, such as climb or grade-adjusted pace, moves to a better model in place, following this section, with no versioned functions.

## Pull requests

For code changes, run `make check` and, for web or OpenAPI changes, `make check-web`. Push to your fork and open a pull request against `main` here. Leave **Allow edits by maintainers** ticked if you'd like help with small fixes on your branch.

We aim to give a first review within a week. CI must pass and review threads must be resolved before merging. Pull requests are squash-merged, so the pull request title becomes the commit message on `main`.

### Review checklist

- One concern per pull request.
- Pull request titles and commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(metrics): add grade-adjusted pace`.
- UI changes include before and after screenshots, taken from `make demo` data so they never show your own runs and can be taken again.
- A change a user, a CLI caller, a library caller or a JSON API client can see adds its entry under `[Unreleased]` in `CHANGELOG.md` in the same pull request, and corrects the entries it makes false. A breaking change starts with `**Breaking:**` and says what to do instead.
- Check the [architecture decisions](docs/adr) before proposing a different approach. Start a Discussion about what has changed since the original decision before implementing it.
- New decisions that are hard to reverse get an ADR in `docs/adr/`.

By contributing you agree that your contributions are licensed under the Apache License 2.0.
