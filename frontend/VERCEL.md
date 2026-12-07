# Deploying Nobati on Vercel

## Preview deployments (demo / mock data)

Create a Vercel project from this repository and set **Root Directory** to `frontend` (leave “Include source files outside the Root Directory” enabled if Vercel offers that option). Select the **Nuxt.js** framework preset, use `npm install` for install and `npm run build` for build, and deploy a branch as a Preview.

Vercel sets `VERCEL=1` and `VERCEL_ENV=preview` for Preview deployments. The build guard now permits the default `NUXT_PUBLIC_API_MODE=mock` in this environment, so a Preview build does not require an API server or `ALLOW_MOCK_BUILD`. It uses the app's mock services and is suitable for visual demos, not real customer data.

To run a mock-mode production build locally for a demo, use:

```sh
npm run build:preview
```

## Production deployment (real API)

The production build guard intentionally still requires the live API. Configure these Vercel Production environment variables:

```text
NUXT_PUBLIC_API_MODE=api
NUXT_PUBLIC_API_BASE_URL=https://<your-public-api-host>
```

The API host must be HTTPS and publicly reachable from the user's browser. Do not use localhost or an emulator address. Keep backend secrets out of `NUXT_PUBLIC_*` variables.

## npm install warnings

Vercel's npm install-script approval warnings are separate from the build-guard failure shown in the deployment log. The reported failure is caused by a mock-mode build running as a production build without `ALLOW_MOCK_BUILD`; Preview builds are now handled safely by Vercel's `VERCEL_ENV` flag. If Vercel later reports a distinct missing native dependency or blocked postinstall script, address that new error specifically rather than enabling arbitrary dependency scripts.
