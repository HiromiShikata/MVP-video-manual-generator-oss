# MVP Video Manual Generator

A Cloudflare Workers application that turns a PC screen recording or a hands-on work video into a step-by-step operation manual with AI.

## Features

- Record a work session in the browser, or upload a video, and store it in R2.
- Generate a manual document (prerequisites, completion criteria, steps) from the recording with OpenAI.
- Edit the start and end of a video for each step and render the edited video.
- Share work through a guided session and a work list.

Feature flags are listed in `FEATURE_FLAGS` in `wrangler.toml`. The `manual`, `recording`, `work-list`, and `work-sharing` flags are enabled in every environment. The `brand` and `bulk-upload` flags are enabled in staging only. The `manual-step-scenes` flag is listed in `FEATURE_FLAGS` in `wrangler.toml` for staging and production, but not in the top-level default, which `src/wrangler.test.ts` keeps unchanged; its off state is covered by the unit tests and by the end-to-end run without flags.

## Requirements

- Node.js and pnpm. `.mise.toml` pins the tool versions.
- A Cloudflare account with Workers, D1, and R2 for deployment.
- An OpenAI API key for the AI features.

## Local development

```sh
pnpm install
pnpm run dev
```

`pnpm run dev` starts Vite for the front end. Local Cloudflare resources are provided by `wrangler dev` (see the `e2e` script for an example that starts it with local D1 and R2 state).

To run locally without the login and sharing attempt limits, create a `.dev.vars` file at the repository root (it is git-ignored and must not be committed) with this line:

```dotenv
RATE_LIMITS_DISABLED_FOR_DEVELOPMENT=true
```

`wrangler dev` reads the value from `.dev.vars`. `wrangler.toml` does not set it, so deployments never turn the limits off, and the e2e script pins it empty so e2e runs keep the limits.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm run typecheck` | TypeScript type check |
| `pnpm run lint` | Biome lint and format check |
| `pnpm test` | Unit and component tests with Vitest |
| `pnpm run build` | Production build with Vite |
| `pnpm run build-storybook` | Storybook build |
| `pnpm run e2e` | Build, then run the Playwright end-to-end suite twice, once with feature flags off and once with them on |
| `pnpm run contract` | Contract health check script |

Playwright specs are named `*.e2e.spec.ts` and sit beside the UI they test.

## Configuration

Set these values for deployment. They are read by the GitHub Actions workflows in `.github/workflows`.

| Name | Kind | Purpose |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | secret | Cloudflare API token used by `wrangler` |
| `CLOUDFLARE_ACCOUNT_ID` | secret | Cloudflare account ID, passed as an environment variable |
| `OPENAI_API_KEY` | secret | Stored as a Worker secret for the AI features |
| `DEPLOY_CHECK_LOGIN_EMAIL` / `DEPLOY_CHECK_LOGIN_PASSWORD` | secret | Account used by the post-deploy login check |
| `PRODUCTION_DEPLOY_ENABLED` | variable | Production deployment runs only when this variable is `true` |

## Deployment

- Production (`deploy-production.yml`) deploys on every push to `main`, when `vars.PRODUCTION_DEPLOY_ENABLED` is `true`. It runs `wrangler deploy` for the production environment, then runs post-deploy checks for health, login, recordings, and saved recording media.
- Staging (`deploy-staging.yml`) deploys one Worker and one D1 database per pull request, creates and migrates the D1 database, and checks that the served bundle matches the built `dist/index.html`. The Worker is deleted when the pull request closes (`cleanup-staging.yml`).
- Storybook previews are published per pull request by `deploy-storybook-preview`.
- Resources (D1 databases and R2 buckets) are declared in `wrangler.toml`. `pnpm run deploy:ensure-resources` runs `scripts/cloudflare/ensure-resources.ts`.

Production and staging each use their own R2 bucket, and the buckets are kept across deployments. Recording object keys are random.

## Testing

- Unit and component tests: `pnpm test`.
- The pre-push hook (`lefthook.yml`) runs only the tests affected by the commits against `origin/main` through `scripts/pre-push-test.mjs`. A test file that passed for the same tree, `origin/main`, `pnpm-lock.yaml` and Node version is recorded under the git directory and is not run again; a working tree with uncommitted changes runs every affected test and records nothing.
- Type check and lint: `pnpm run typecheck` and `pnpm run lint`.
- End-to-end: `pnpm run e2e` (Playwright). The E2E harness uses the reserved feature-flag name `e2e-base`, which no product code reads.

## License

MIT. See [LICENSE](LICENSE).
