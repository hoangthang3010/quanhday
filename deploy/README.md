# Oracle Cloud deployment

The production stack targets an Ubuntu 24.04 ARM64 VM with an existing host
nginx. GitHub Actions builds ARM64 images in GHCR after the `CI` workflow
succeeds on `main`; the deploy job pulls those images over SSH and runs Docker
Compose. The Compose project is named `deploy`, so its `postgres_data` volume
remains `deploy_postgres_data`. The database, backend, and frontend use VM
ports 5433, 8005, and 3005 respectively.

## 1. Prepare the Oracle VM

Create a DNS `A` record for `quanhday.hoantiennhanh.vn` pointing to the VM's
public IPv4 address. Configure the OCI network security list/NSG and VM
firewall to allow inbound TCP 22, 80, and 443 only. Restrict direct access to
port 5433; the backend and frontend bind to loopback on 8005 and 3005 for
nginx to proxy.
Keep Cloudflare in front of nginx and configure the Cloudflare SSL/TLS mode as
**Full (strict)**.

Copy this repository's `deploy/setup-oci-ubuntu.sh` to the VM and run it as
root, passing the SSH account that GitHub Actions will use:

```sh
sudo bash setup-oci-ubuntu.sh ubuntu
```

The account must already have SSH access. Log out and back in after the script
adds it to the Docker group. Verify `docker compose version` before
continuing.

Create `~/apps/quanhday/deploy/.env.production` on the VM before the first
deployment. This file must contain the production values for `POSTGRES_DB`,
`POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`, `JWT_SECRET_KEY`,
`ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS`, `APP_NAME`, `CORS_ORIGINS`,
`DEBUG`, and `NOMINATIM_USER_AGENT`. `DATABASE_URL` must use the Compose
database hostname `db` and port `5432`, with URL-encoded special characters in
the password. Keep this file private and manage it on the VM; the deploy
workflow does not upload, replace, or modify it.

## 2. Configure host nginx

Reuse the TLS directives/certificate setup already used by the other
subdomains. Add a `server` block for `quanhday.hoantiennhanh.vn` that proxies
the app to its VM ports:

```nginx
server {
    listen 80;
    server_name quanhday.hoantiennhanh.vn;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name quanhday.hoantiennhanh.vn;

    # Reuse the ssl_certificate and ssl_certificate_key directives used by
    # the existing Cloudflare Origin CA certificate on this server.

    location /api/ {
        proxy_pass http://127.0.0.1:8005;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location = /health {
        proxy_pass http://127.0.0.1:8005/health;
        proxy_set_header Host $host;
    }

    location / {
        proxy_pass http://127.0.0.1:3005;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Replace the certificate comment with the real certificate directives or the
same include already used for the other HTTPS virtual hosts. Validate with
`sudo nginx -t` and reload nginx only after it succeeds. This repository does
not overwrite the host's nginx configuration.

## 3. Configure GitHub Actions

The deploy job uses these existing repository secrets:

| Secret | Purpose |
| --- | --- |
| `OCI_HOST` | VM public IPv4 address or SSH hostname |
| `OCI_USER` | SSH account, for example `ubuntu` |
| `OCI_SSH_PRIVATE_KEY` | Private half of the deployment SSH key |
| `OCI_SSH_KNOWN_HOSTS` | Verified SSH host-key line for the VM |

It also requires the repository variable `OCI_DEPLOY_ENABLED` to be `true`.
The workflow checks out the commit tested by `CI`, then uploads only
`deploy/compose.prod.yml` and `deploy/Dockerfile.postgis` to
`~/apps/quanhday/deploy`. It uses `sudo docker compose` on the VM and checks
`http://127.0.0.1:8005/health` and `http://127.0.0.1:3005/` up to 20 times,
waiting 5 seconds between attempts. It does not upload `.env.production` or
use GHCR read credentials; the published GHCR images must be publicly
pullable by the VM.

Verify the SSH host fingerprint before configuring the known-hosts value.
Never disable SSH host-key verification. Keep SSH credentials in GitHub
Secrets; do not commit them or paste them into chat.

## 4. Deploy and bootstrap

The first rollout requires the VM prerequisites, nginx, and the existing
`.env.production` file above. Push or merge a change to `main`. Once CI passes,
the workflow builds and publishes `linux/arm64` images, deploys the tested
commit, builds the PostGIS database image on the VM, and starts the Compose
stack. The health checks must succeed before the deploy job completes.

The Compose project and volume are stable across deployments:

```sh
cd ~/apps/quanhday/deploy
sudo docker compose --project-name deploy --env-file .env.production \
  -f compose.prod.yml ps
sudo docker compose --project-name deploy --env-file .env.production \
  -f compose.prod.yml logs --tail=100
```

Create the first administrator interactively after deployment:

```sh
cd ~/apps/quanhday/deploy
sudo docker compose --project-name deploy --env-file .env.production \
  -f compose.prod.yml exec backend python -m app.scripts.create_admin
```

Back up the `deploy_postgres_data` and `deploy_business_media` volumes
regularly; the latter contains uploaded business photos. Updating images is
automated; database backups and Oracle VM recovery remain operational
responsibilities.
