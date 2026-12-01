# TRENDORA

React, TypeScript, Redux Toolkit storefront with a local Node API for vendor onboarding and admin approval.

## Run locally

Start both the API and Vite together:

```sh
npm run dev
```

The Vite server proxies `/api` to `http://localhost:8787`. Vendor applications, products, and marketplace records persist in `server/data/marketplace.json`.

## Demo admin

- Email: `admin@trendora.demo`
- Password: `TrendoraAdmin123!`

Vendors apply at `/vendor/register`. An admin reviews applications at `/admin`; approved vendors can then sign in at `/vendor` with the email and password used in their application.

To change the local demo admin credentials, set `TRENDORA_ADMIN_EMAIL` and `TRENDORA_ADMIN_PASSWORD` before starting the API. `npm start` builds the frontend and serves it with the API from port 8787.

This file-backed API is intended for local demos. A public deployment should use managed database storage, HTTPS, and production account/session controls.
