# Publishing makerun.dev

Merge the static site under `apps/landing/` into `main`. The Hetzner host checks GitHub about once a minute and publishes the latest version of that directory. A merge elsewhere in the repository leaves the site alone. No tag or package release is required.

The [read-only demo](../demo/README.md) runs separately. The landing page links to it, and the static site publisher leaves its container and route alone.

The [timer](makerun-landing.timer) starts an [unprivileged service](makerun-landing.service). It fetches the public branch without credentials. The [publisher](../../scripts/deploy_landing.py) reads Git objects directly and never runs code from a checkout. Only regular files in the landing page directory are eligible. It skips dotfiles, hidden directories and JSON files, including image prompts.

Before publishing, it checks that `index.html` has content and that its local `src` and `href` targets exist. A failed fetch or check keeps the live page in place. The next run retries. The [deployment test](../../scripts/tests/test_deploy_landing.py) exercises this with a temporary Git repository.

## Check a deployment

On the host, run the following as an administrator.

```sh
systemctl list-timers makerun-landing.timer
journalctl -u makerun-landing.service -n 25
readlink /var/lib/makerun-landing/public/current
curl -fsSI https://makerun.dev/
```

Compare the link target with `git rev-parse origin/main:apps/landing` after fetching main locally. Until the first landing page merge, `bootstrap` serves the original manual release. To check for updates immediately, run `systemctl start makerun-landing.service`.

Caddy mounts only the public directory, read-only. Each release has its own directory named for its Git tree. Replacing the `current` link switches the whole page without restarting Caddy. Browsers revalidate the files on their next visit. Traefik handles TLS and Caddy redirects `www` to the same path and query on the apex domain.

## Roll back

Revert the landing page change on `main` through a pull request. For an immediate rollback, stop the timer with `systemctl stop makerun-landing.timer` and let any running check finish. In `/var/lib/makerun-landing/public`, use `ls -l` to identify the previous release. Set `previous` to its directory name and switch the link.

```sh
test -s "$previous/index.html" && ln -s "$previous" rollback && mv -Tf rollback current
```

After the fix merges, run `systemctl start makerun-landing.timer` and confirm the live tree matches the fixed version. The host retains the current and previous Git releases plus the original bootstrap copy.

## Install on a replacement host

The host needs Python 3.10+, Git, systemd, Docker Compose and Dokploy's existing Traefik network, HTTPS redirect and certificate resolver. Copy the five configuration files in this directory and `scripts/deploy_landing.py` to `/srv/makerun/landing/` as root. Updates to the publisher or hosting configuration require a separate installation on the host.

On a fresh host with the page already on `main`, run the following as root.

```sh
set -e
cd /srv/makerun/landing
useradd --system --user-group --home-dir /var/lib/makerun-landing --no-create-home --shell /usr/sbin/nologin makerun-landing
install -m 0644 makerun-landing.service makerun-landing.timer /etc/systemd/system/
systemctl daemon-reload
systemctl start makerun-landing.service
test -s /var/lib/makerun-landing/public/current/index.html
docker compose up -d
docker exec makerun-landing wget -qO- http://127.0.0.1:8080/ | cmp - /var/lib/makerun-landing/public/current/index.html
route=/etc/dokploy/traefik/dynamic/makerun-site.yml
install -m 0644 makerun-site.yml "$route.next"
mv -f "$route.next" "$route"
systemctl enable --now makerun-landing.timer
```
