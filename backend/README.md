# Quanh Đây API

FastAPI + SQLAlchemy async API using PostgreSQL/PostGIS. Python 3.12 is used in
the container. Run commands from this directory.

## Local development

Create a PostgreSQL database with PostGIS and set `DATABASE_URL` (see
`.env.example`). Then install packages and migrate:

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload
```

OpenAPI docs are at `/docs`; health check is `/health`.

## Accounts and management

Set a long, unique `JWT_SECRET_KEY` before deployment. Access tokens last 15
minutes; refresh tokens are stored server-side and rotated after use. Passwords
are hashed with Argon2. New registrations receive the `owner` role; do not make
the first admin through public registration:

```sh
python -m app.scripts.create_admin
```

The command prompts for the initial admin credentials. Sign in through
`POST /api/v1/auth/login` for owner accounts; admin sign-in is isolated at
`POST /api/v1/auth/admin/login` and only issues tokens to active admin accounts.
It accepts the admin email or a unique admin email local-part. Owner tools are
under `/api/v1/owner`, and administration is under `/api/v1/admin`. Owners can
edit their own businesses, hours, images, menu, service modes (`dine_in`,
`takeaway`, `delivery`, or `online_only`), and external links. Changes to
approved listings return them to `pending`.

The public can submit new listings through `POST /api/v1/business-suggestions`
and edits through `POST /api/v1/businesses/{slug}/suggestions`. These requests
only create pending suggestions; admins list and decide them through
`GET /api/v1/admin/suggestions` and `PATCH /api/v1/admin/suggestions/{id}`.
Approval creates a new public listing or applies the proposed changes.
The public can report poor service quality through
`POST /api/v1/businesses/{slug}/quality-complaints`, with a required note and up
to three JPEG, PNG, or WebP evidence images (8 MB per image, 20 MB total).
Reports go to admins for verification; approving a quality complaint hides the
business listing, while rejecting it leaves the listing unchanged.
Businesses may have multiple external links, each categorized as `social` or
`review`; only HTTP(S) URLs are accepted.
Admins can also review listings, update locations, manage user access, and
create or edit categories and areas.

New business suggestions can include menu items and per-item categories. The
public `POST /api/v1/menu-ocr` endpoint accepts JPEG, PNG, or WebP images up to
8 MB, runs Vietnamese/English Tesseract OCR, and returns a draft of detected
business details and menu items. Images are processed in memory and are not
stored. Review OCR output before submitting it with the business suggestion.
The API container installs Tesseract and its Vietnamese/English language data.
For local development outside Docker, install the Tesseract binary and both
language packs as well; the Python dependency is only its wrapper.

Public business responses include `service_modes` and `is_open_now`; the latter
is derived from the configured hours in the `Asia/Ho_Chi_Minh` time zone and is
`null` when hours are unavailable.
Public list, detail, and menu endpoints omit permanently closed businesses. The
business list also omits businesses known to be closed now, but includes those
that have not opened yet today and those without configured hours. Responses
include `opening_status` (`open`, `not_yet_open`, `closed`, or `unknown`), so
active businesses can still have a closed status outside their operating hours.

Public business data reads (`GET /api/v1/businesses` and its detail/menu routes)
are limited to 60 requests per minute per client IP. Excess requests receive
HTTP 429 and a `Retry-After` header. The API issues an HTTP-only browser cookie
and stores only its SHA-256 hash. A browser is permanently blacklisted after
three separate rate-limit incidents within 24 hours; repeated 429 responses
within five minutes count as one incident. Deleting the cookie or changing
browsers can bypass this device identification, and User-Agent is not treated
as a unique device identifier. Remove a blocked entry from
`public_device_abuse` to unblock it.

Map viewport searches that include all four bounds (`west`, `south`, `east`,
`north`) use a separate limit of 600 requests per minute per IP, so panning the
map does not consume the regular 60-request quota. The separate ceiling still
limits automated bulk requests using viewport queries.

The IP rate limit is in-process and assumes one API worker; use a shared rate
limiter or an edge/WAF rule if scaling to multiple workers or replicas. The
device blacklist is stored in the database and persists across restarts.
Rate limiting slows bulk collection but cannot prevent copying public data.
When behind Cloudflare, the API uses the validated `CF-Connecting-IP` address
when syntactically valid; restrict direct origin access so clients cannot
spoof that header.

Address search is publicly available through `/api/v1/geocoding/search`;
typeahead suggestions use `/api/v1/geocoding/suggest` via Photon because public
Nominatim does not permit autocomplete. Both are cached and serialized to at
most one uncached provider request per second per process. Keep the API at one
worker per deployment unless the rate limiter and cache are moved to shared
storage. Set `NOMINATIM_USER_AGENT` to identify the deployed service and provide
a contact email or website, and retain OpenStreetMap attribution in the UI.

## Seed import

The supplied JSON file is imported using its unique `slug`; repeated imports
update changed records and leave unchanged records alone. Businesses changed
by an admin are marked and skipped by later seed imports. Validation occurs
before database writes and reports the source record number on errors.

```sh
python -m app.scripts.seed ../ocean-park-1-an-uong-cafe.json
```

Coordinate-only CSV updates accept exactly `slug,lat,lng` and update no other
business fields:

```sh
python -m app.scripts.update_locations ./locations.csv
```

Missing/placeholder coordinates are stored as SQL `NULL`; `has_location` is a
stored generated column and cannot drift from the PostGIS geography point.

## Continuous integration

The repository GitHub Actions workflow runs the backend pytest suite, compiles
Python modules, and generates migration SQL in offline mode. It also runs the
frontend lint, type-check, production build, and npm audit on pushes and pull
requests targeting `main`.
