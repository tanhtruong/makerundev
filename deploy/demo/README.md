# Hosting demo.makerun.dev

[The demo](https://demo.makerun.dev/) runs on the landing page host. Its DNS record is a CNAME from `demo` to `makerun.dev`. Traefik terminates HTTPS and forwards GET and HEAD requests for this name to `makerun-demo:8010` on the existing Dokploy network. The container publishes no host port. Keep the private server and its data off this route.

The Dockerfile’s `demo` target starts one worker with the [public demo entry point](../../scripts/public_demo.py). It has a read-only root filesystem and generates the recordings in memory-backed temporary storage. Restarts regenerate the sample history and can take several minutes. The default Docker build still starts the private server.

## Deploy a revision

From the repository root on the build machine, set `HOST` to the SSH destination for the landing page host. Use a clean checkout and a fresh tag for each build. The host needs Docker Compose, the attachable `dokploy-network`, and the same HTTPS redirect and certificate resolver as the [static site](../landing/README.md).

```sh
set -e
version=$(git rev-parse --short HEAD)
docker buildx build --platform linux/amd64 --target demo --load -t "makerun-demo:$version" .
docker image save --platform linux/amd64 "makerun-demo:$version" | gzip -1 | ssh "$HOST" 'docker image load'
ssh "$HOST" 'install -d -m 0755 /srv/makerun/demo'
scp deploy/demo/compose.yml deploy/demo/makerun-demo.yml "$HOST:/srv/makerun/demo/"
ssh "$HOST" "cd /srv/makerun/demo && printf 'DEMO_VERSION=%s\\n' '$version' > .env && docker compose up -d --wait --wait-timeout 360"
```

Keep the previous image and tag for rollback. On the host, verify the container before installing the route. The first command must print 200 activities and the second must print 405.

```sh
cd /srv/makerun/demo
docker exec makerun-demo /app/.venv/bin/python -c 'import json, urllib.request as u; print(json.load(u.urlopen("http://127.0.0.1:8010/api/activities"))["total"])'
docker exec makerun-demo /app/.venv/bin/python -c 'import http.client as h; c=h.HTTPConnection("127.0.0.1",8010); c.request("POST","/api/activities"); print(c.getresponse().status)'
```

For the first deployment, wait until the DNS name resolves to the host before enabling HTTPS. On the host, install the route on first use and whenever its configuration changes.

```sh
cd /srv/makerun/demo
route=/etc/dokploy/traefik/dynamic/makerun-demo.yml
install -m 0644 makerun-demo.yml "$route.next"
mv -f "$route.next" "$route"
curl -fsS https://demo.makerun.dev/ | grep 'data-demo='
```

Confirm the [browser and API checks](../../docs/public-demo.md#host-it-separately) after certificate issuance. The proxy caps request bodies at 16 KiB and allows 20 requests per second per address with a burst of 80. The app separately restricts paths and refuses writes. The [landing page publisher](../landing/README.md) does not rebuild this service.

## Roll back

In `/srv/makerun/demo`, set `DEMO_VERSION` in `.env` to the previous tag and run `docker compose up -d --wait --wait-timeout 360`. Restore the matching Compose and route files if they changed. To take the demo offline, move only `makerun-demo.yml` out of Traefik’s dynamic directory before running `docker compose down` in the demo directory.
