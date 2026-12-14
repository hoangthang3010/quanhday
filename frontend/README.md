# Quanh Đây frontend

Next.js App Router frontend for the Quanh Đây local-services directory.

## Getting Started

Use Node.js 22.15.0 (see `.nvmrc`) and configure the backend URL in
`.env.local`:

```bash
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Public discovery is
available without an account. Owners can sign up at `/login` and manage
businesses at `/dashboard`; admins use `/admin`.

## Local UI work against production API

The ignored `.env.local` can point server-rendered requests to the production
API while routing browser requests through the local Next.js dev server. Set
`API_INTERNAL_URL` and `API_PROXY_ORIGIN` to the production API origin, and set
`NEXT_PUBLIC_API_BASE_URL=/api/v1`. The development rewrite avoids requiring a
production CORS change for `localhost`. Restart `npm run dev` after changing
these variables. Avoid testing write operations against production data.

## Management screens

The owner dashboard supports business details, contact links, opening hours,
service modes, image URLs, menu items, and location selection by map click,
address search, or pasted `lat, lng`. Search supports nearby radius filtering
and shows approximate straight-line distances in list cards. The map loads all
matching located businesses across API pages, uses category pins with names in
the native marker title and click popup, and shows green pins for currently
open businesses. Hover labels show the business name, and the map can zoom to
level 22. Search supports nearby radius, open-now, category, price, and area
filters. The map is the default search view and keeps compact, separate
controls for open-now, category, and sub-area. On mobile, the search map extends
edge-to-edge; page zoom is disabled while map zoom remains available.
Listings without saved service modes explicitly show that the
information has not been updated; owners can set dine-in, takeaway, delivery,
or online-only in the dashboard. The admin dashboard provides moderation,
user access controls, missing-location workflows, and category/area
management. Browser sessions keep the short-lived access token and rotating
refresh token in `sessionStorage`; production deployments should serve the app
over HTTPS.

## Continuous integration

GitHub Actions runs lint, TypeScript checks, a production build, and the npm
dependency audit. Backend tests, Python compilation, and offline Alembic
migration generation run in the same workflow on pushes and pull requests
targeting `main`. Successful CI on `main` builds ARM64 images; deployment to
Oracle Cloud is gated by the `OCI_DEPLOY_ENABLED` repository variable and the
secrets described in [deploy/README.md](../deploy/README.md).
