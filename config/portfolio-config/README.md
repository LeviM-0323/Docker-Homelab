# Personal website

The Next.js application is now configured to serve `levimclean.world` through
the existing nginx-proxy and Let's Encrypt services. The PHP site is no longer
routed through the public proxy. The site has a small fresh authentication
layer using the existing `users` table, with protected account and admin pages.
Legacy account preservation and import are intentionally out of scope.

## Start the site

From the repository root, rebuild and start the proxy and portfolio services:

```sh
docker compose up --build -d nginx nginx-proxy acme-companion portfolio
```

Once DNS for `levimclean.world` points to this server and the services are
healthy, open `https://levimclean.world`. Check readiness on the Docker host:

```sh
curl --fail --header 'Host: levimclean.world' http://127.0.0.1/api/health
```

Compose reports container readiness from `/api/health`. Set
`PORTFOLIO_DATABASE_URL` for the production service. The application creates
the `portfolio_sessions` table on first account access; the existing `users`
table must already be present.

## Local development

Use Node.js 20.9 or newer:

```sh
npm ci
npm run dev
```

## HTTP acceptance tests

From this directory, run:

```sh
npm run test:e2e
```

The test command starts a one-off app with the `portfolio-test` Compose profile,
runs the HTTP tests inside the app container, then removes the test container.
The test app has no published host port and is not attached to the production
proxy or database network.

The checks cover the public health response, server-rendered public pages, and
the basic sign-in/session flow against an isolated MySQL database.
