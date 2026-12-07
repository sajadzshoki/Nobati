# Deploying Nobati on Vercel

## Mock demo (no API)

Create a Vercel project from this repository and set **Root Directory** to `frontend`. Select the **Nuxt.js** framework preset and use `npm run build` as the build command.

Set `NUXT_PUBLIC_API_MODE=mock` in the Vercel environment(s) where you want the demo. Leave `NUXT_PUBLIC_API_BASE_URL` unset. Vercel Preview and Production deployments both allow mock mode; the app uses its built-in sample businesses and other mock services, with no backend required. The mock data is for visual demos only and is not real or shared application data.

To run a mock-mode production build locally outside Vercel, use:

```sh
npm run build:preview
```

## Production deployment with a real API

For a real production environment, configure:

```text
NUXT_PUBLIC_API_MODE=api
NUXT_PUBLIC_API_BASE_URL=https://<your-public-api-host>
```

The API host must be HTTPS and publicly reachable from the user's browser. Do not use localhost or an emulator address. Keep backend secrets out of `NUXT_PUBLIC_*` variables.

## npm install warnings

Vercel's npm install-script approval warnings are separate from the build-guard failure. If Vercel later reports a distinct missing native dependency or blocked postinstall script, address that specific error rather than enabling arbitrary dependency scripts.
