# BayCheck UI

BayCheck is an Angular 22 application for completing safety inspections and
tracking corrective actions through independent verification.

## Features

- Store dashboard with open, high-severity, and overdue summaries
- Mobile-friendly pass/fail inspection checklist
- Required failure notes and generated corrective-action links
- Corrective-action assignment, fix, reject, and verify controls
- Immutable audit timelines
- BayCheck Entra sign-in and role-aware navigation
- In-memory fictional demo mode that never calls the live API

## Requirements

- Node.js `^22.22.3`, `^24.15.0`, or `>=26.0.0`
- npm
- For live mode, a BayCheck API and Entra API/SPA registrations

## Run locally

```powershell
cd src\BayCheck.Web
npm ci
npm start
```

Open `http://localhost:4200` and select **Explore demo**. Demo data is isolated
in memory and resets on page reload.

## Runtime configuration

Local and deployed browser-safe settings live in
`public\baycheck-config.js`. It contains only public values:

```js
window.__BAYCHECK_CONFIG__ = {
  apiBaseUrl: "https://localhost:7273",
  apiApplicationId: "<API_CLIENT_ID>",
  tenantId: "<ENTRA_TENANT_ID>",
  spaClientId: "<SPA_CLIENT_ID>"
};
```

Register `http://localhost:4200` or the deployed Static Web App origin as the
SPA redirect URI. Never place secrets or access tokens in this file.

The API app registration and SPA can temporarily reuse the existing WorkLedger
Entra registrations during development. Before a public demo, use dedicated
BayCheck registrations and configure the variable group accordingly so app
consent, roles, audiences, and redirects are clearly BayCheck-specific.

## Verify

```powershell
npm test -- --watch=false
npm run build
npx prettier --check src
```

The production output is `dist\baycheck-web\browser`.

## Deployment

The Azure pipeline builds and deploys a Free-tier Static Web App. Before deploy,
it writes `baycheck-config.js` using:

- `azureTenantId`
- `apiApplicationId`
- `spaClientId`
- the BayCheck API host selected by the branch

Additional pipeline variables:

- `azureSubscriptionId`, `TF_PREFIX`, `TF_ENV`
- `TF_STATE_STORAGE_ACCOUNT`
- `AZURE_SERVICE_CONNECTION` or the configured service connection

The UI controls presentation only. The API remains responsible for role,
organization, store-membership, and workflow enforcement.

## Project structure

```text
src/BayCheck.Web/src/app/
  components/  Reusable presentation
  core/        Models, runtime auth configuration, guards, interceptor
  pages/       Route-level dashboard, inspection, action, and admin screens
  services/    Authentication, roles, API, and isolated demo data
infra/         Static Web App infrastructure
pipelines/     Build, runtime configuration, and deploy pipeline
```
