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

The staged portfolio app serves `/api/homepage_status` with the `status`,
`version`, and `message` fields expected by the Homepage custom widget. Its
`/api/homepage_status.php` URL rewrites to this route without changing the live
PHP endpoint.

The contact form and account-verification messages use SMTP configured through
`PORTFOLIO_SMTP_HOST`, `PORTFOLIO_SMTP_PORT`, `PORTFOLIO_SMTP_SECURE`,
`PORTFOLIO_SMTP_USERNAME`, `PORTFOLIO_SMTP_PASSWORD`, and
`PORTFOLIO_SMTP_FROM`. Set `PORTFOLIO_CONTACT_EMAIL` to the contact-form
recipient. SMTP credentials are passed only to the server container. The
staging test profile routes mail to Mailpit and uses a non-deliverable test
recipient.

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

The checks cover the public health and Homepage status responses,
server-rendered public pages, and the sign-in, registration, email-verification,
and session flows against an isolated MySQL database and Mailpit test mail sink.
