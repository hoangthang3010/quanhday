# Oracle Cloud deployment

The production stack targets an Ubuntu 24.04 ARM64 VM. GitHub Actions builds
ARM64 images in GHCR after the `CI` workflow succeeds on `main`. Deployment
uses SSH and Docker Compose; Caddy obtains and renews HTTPS certificates.

## 1. Prepare the Oracle VM

Create a DNS `A` record for `quanhday.hoantiennhanh.vn` pointing to the VM's
public IPv4 address. In the OCI network security list/NSG and the VM firewall,
allow inbound TCP 22, 80, and 443, plus UDP 443 for HTTP/3. Do not expose
PostgreSQL or the backend port publicly.

Copy this repository's `deploy/setup-oci-ubuntu.sh` to the VM and run it as
root, passing the SSH account that GitHub Actions will use:

```sh
sudo bash setup-oci-ubuntu.sh ubuntu
```

The account must already have SSH access using a public key. Log out and back
in after the script adds it to the Docker group. Verify `docker compose version`
before continuing.

## 2. Configure GitHub Actions

Add these **repository secrets** under Settings → Secrets and variables →
Actions:

| Secret | Value |
| --- | --- |
| `OCI_HOST` | VM public IPv4 address or SSH hostname |
| `OCI_USER` | SSH account, for example `ubuntu` |
| `OCI_SSH_PRIVATE_KEY` | Private half of the deployment SSH key |
| `OCI_SSH_KNOWN_HOSTS` | Verified SSH host-key line for the VM |
| `OCI_ENV_FILE` | Complete multiline production environment file (template below) |
| `GHCR_READ_USER` | GitHub account allowed to read the private packages |
| `GHCR_READ_TOKEN` | Personal access token with `read:packages` only |

Verify the host fingerprint from the Oracle console before storing the output
of `ssh-keyscan -H <OCI_HOST>` in `OCI_SSH_KNOWN_HOSTS` (use exactly the same
host value as the `OCI_HOST` secret). Never disable SSH host-key verification.
Keep the private key and package token in GitHub Secrets; do not commit them
or paste them into chat.

Add the repository variable `OCI_DEPLOY_ENABLED` with value `true` only after
the VM, DNS, secrets, and ingress rules are ready. Until then, the ARM64 images
can be built and published, but the deploy job remains skipped.

## 3. Production environment

Use long, unique credentials. `DATABASE_URL` must use the same database name,
username, and password as the `POSTGRES_*` values. URL-encode special
characters in the URL password.

```dotenv
SITE_DOMAIN=quanhday.hoantiennhanh.vn
POSTGRES_DB=quanhday
POSTGRES_USER=quanhday
POSTGRES_PASSWORD=replace-with-a-long-random-url-safe-password
DATABASE_URL=postgresql+asyncpg://quanhday:replace-with-a-long-random-url-safe-password@db:5432/quanhday
JWT_SECRET_KEY=replace-with-a-different-long-random-secret
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=30
APP_NAME=Quanh Đây API
CORS_ORIGINS=["https://quanhday.hoantiennhanh.vn"]
DEBUG=false
NOMINATIM_USER_AGENT=QuanhDay/0.1 (contact: replace-with-your-email)
```

The app and Caddy share the domain; Caddy sends `/api/*` and `/health` to
FastAPI and other paths to Next.js. The PostGIS database stays on the private
Compose network and persists in a named volume.

## 4. Deploy and bootstrap

Push or merge a change to `main`. Once CI passes, the deploy workflow builds
and publishes `linux/arm64` images, then connects to the VM and updates the
Compose stack. Caddy can issue a certificate after DNS resolves to the VM and
ports 80/443 are reachable from the internet. The first rollout may take a few
minutes while the database initializes and Alembic applies migrations.

Create the first administrator interactively after deployment:

```sh
cd ~/quanh-day
docker compose --env-file .env.production -f compose.prod.yml \
  exec backend python -m app.scripts.create_admin
```

Check service status and logs with:

```sh
docker compose --env-file .env.production -f compose.prod.yml ps
docker compose --env-file .env.production -f compose.prod.yml logs --tail=100
```

Back up the `postgres_data` volume regularly. Updating images is automated;
database backups and Oracle VM recovery remain operational responsibilities.
