# BayCheck UI

BayCheck is an Angular 22 application for completing safety inspections and
tracking corrective actions through independent verification.

[Interview prep](INTERVIEW_PREP.md) summarizes the UI architecture, demo flow,
and technical tradeoffs for walkthroughs.

## Features

- Store dashboard with open, high-severity, and overdue summaries
- Mobile-friendly pass/fail inspection checklist
- Required failure notes and generated corrective-action links
- Corrective-action assignment, fix, reject, and verify controls
- Manager assignment to active store members and admin template creation/publishing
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

BayCheck uses separate Entra registrations for its API and SPA. Before a public
demo or production deployment, verify the configured tenant, API audience and
scope, app-role assignments, consent, and SPA redirect URIs match those
registrations and the deployed origins.

## Verify

```powershell
npm test -- --watch=false
npm run build
npx prettier --check src
```

The production output is `dist\baycheck-web\browser`.

## Deployment

The Azure pipeline manages a Free-tier Static Web App. Before deployment, it
writes `baycheck-config.js` using:

- `azureTenantId`
- `apiApplicationId`
- `spaClientId`
- the BayCheck API host for `TF_ENV`

Additional pipeline variables:

- `azureSubscriptionId`, `TF_PREFIX`, `TF_ENV`
- `TF_STATE_STORAGE_ACCOUNT`
- `AZURE_SERVICE_CONNECTION`

Pushes to `main` only build and test. To use Azure, manually run this pipeline on
`main` and select `operation`:

- `plan`: build and show a Terraform plan without applying it.
- `deploy`: build, plan and apply, then deploy the UI. Review a separate `plan`
  run first; `deploy` creates and applies a new plan. Deletions and replacements
  are rejected.
- `destroy`: enter `DESTROY-BAYCHECK-UI` in `destroyConfirmation` to remove the
  BayCheck Static Web App. This does not delete the API or database; run the API
  teardown separately.

The existing shared resource group and Terraform state backend must already
exist. Destroy checks the UI state and resource ID and retains shared resources
and its state blob. Those resources may still incur charges, and separately
created resources require separate cleanup. Only authorized users should be
able to queue runs and use the service connection; confirmation text is not an
access-control boundary. These Azure operations have not yet been verified by a
cloud deployment or teardown.

After deployment, add the UI's actual origin to the API `ALLOWED_ORIGINS`
variable and redeploy the API. Add the UI URL to the SPA's Entra redirect URIs.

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
