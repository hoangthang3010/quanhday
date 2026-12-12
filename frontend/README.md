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

## Management screens

The owner dashboard supports business details, contact links, opening hours,
image URLs, menu items, and location selection by map click, address search,
or pasted `lat, lng`. The admin dashboard provides moderation, user access
controls, missing-location workflows, and category/area management. Browser
sessions keep the short-lived access token and rotating refresh token in
`sessionStorage`; production deployments should serve the app over HTTPS.

## Continuous integration

GitHub Actions runs lint, TypeScript checks, a production build, and the npm
dependency audit. Backend tests, Python compilation, and offline Alembic
migration generation run in the same workflow on pushes and pull requests
targeting `main`. Successful CI on `main` builds ARM64 images; deployment to
Oracle Cloud is gated by the `OCI_DEPLOY_ENABLED` repository variable and the
secrets described in [deploy/README.md](../deploy/README.md).
