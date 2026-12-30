# DeployDock

DeployDock is a single-operator deployment tool for a reviewed static or React/Vite site. It builds a pinned GitHub commit in AWS CodeBuild, publishes an immutable release to private S3 storage, and serves it through CloudFront. The dashboard shows build progress, release history, and rollback controls. The [verified test site](https://d1g47dxdwad7uy.cloudfront.net/) currently serves the original release.

The console uses React, TypeScript, and Vite. A loopback Node.js backend streams state with server-sent events and shares its AWS SDK v3 release engine with the CLI. Terraform defines the AWS stack in `us-east-1`.

## Architecture

```mermaid
flowchart LR
    Operator[Dashboard or CLI] --> Engine[Local Node.js release engine]
    GitHub[Approved GitHub repository] -->|Signed push via HTTPS proxy| Engine
    Engine -->|Start and poll pinned build| Build[AWS CodeBuild]
    Build -->|Fetch exact commit| GitHub
    Build -->|Write staging artifacts| S3[Private Amazon S3]
    Build --> Logs[CloudWatch Logs]
    Engine -->|Read staging and seal releases| S3
    Engine -->|Publish release pointer| Router[CloudFront Function]
    Visitor --> CDN[CloudFront HTTPS]
    CDN --> Router
    CDN -->|Origin Access Control| S3
```

## Deployment lifecycle

1. The operator selects a reviewed revision, or GitHub sends an approved push. CodeBuild fetches the exact SHA and writes artifacts under a unique staging prefix.
2. The engine checks output, writes release objects conditionally, and writes the manifest last. The build role can stage artifacts and write logs but cannot publish releases.
3. The engine updates and publishes the CloudFront router with an ETag guard. It checks the root page, nested route, and asset hashes over HTTPS.
4. Rollback republishes the pointer to a previously sealed release and verifies it over HTTPS. It does not start another build.

The AWS dashboard and webhook are restricted to [mithun-024/deploydock-test-app](https://github.com/mithun-024/deploydock-test-app). Manual dashboard deployment pins the reviewed initial commit. The webhook validates the HMAC over the raw body, repository, owner, non-forced push to `main`, explicitly approved full SHA, and current branch tip. A private per-SHA journal prevents repeat builds across redeliveries and server restarts. Keep credentials, OAuth settings, webhook secrets, Terraform state, and plans out of Git.

## Run locally

Use Node.js 22.12+ and npm. Start the simulated console from the repository root:

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:4173`. Import the trusted fixture to exercise deployment, failure, and rollback locally. Demo records live under `.local/console` and require no AWS credentials. The fixture can be installed independently with `npm --prefix fixture ci`.

For the existing AWS stack, sign in using the named non-root `deploydock` profile and use the private Terraform state associated with that stack:

```sh
AWS_PROFILE=deploydock DEPLOYDOCK_MODE=aws npm run dev
```

Keep the dashboard and operator APIs on loopback. When GitHub OAuth is configured, AWS mutations additionally require the repository owner's GitHub session. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` on the server and register `http://127.0.0.1:4173/auth/callback` as the callback. For a new stack, follow the [IAM handoff](iam/DEPLOYMENT-HANDOFF.md) and review a private plan from `sh scripts/plan-day1.sh` before any apply. Stay on the AWS Free Plan and monitor the development budget.

### Temporary webhook

Forward only `POST /api/github/webhook` through a public HTTPS proxy or temporary tunnel. Route it to the loopback server, set the upstream Host to `127.0.0.1:4173`, and preserve the raw body and GitHub headers. Do not forward dashboard, auth, or administrative routes.

Configure the fixture repository webhook for JSON push events with TLS verification enabled. Set a fresh shared secret privately in GitHub and in the server's `DEPLOYDOCK_WEBHOOK_SECRET`. Set `DEPLOYDOCK_APPROVED_PUSH_SHAS` to a space-separated list of reviewed full SHAs. Protect and retain `.local/github-push`. The demo webhook is currently disabled.

## Dashboard screenshots

Captured at 1440px in Chromium against isolated **local demo** data. Live AWS evidence is recorded separately in [PROGRESS.md](docs/PROGRESS.md).

| View | Screenshot |
| --- | --- |
| Overview | ![Dashboard overview in local demo mode](docs/screenshots/overview.jpg) |
| Deployment history | ![Deployment history in local demo mode](docs/screenshots/deployment-history.jpg) |
| Deployment details | ![Deployment details and phase output in local demo mode](docs/screenshots/deployment-details.jpg) |
| Rollback | ![Earlier deployment with its rollback control in local demo mode](docs/screenshots/rollback.jpg) |

## Verification

- Live AWS: CodeBuild releases A and B passed HTTPS checks, followed by a verified A → B → A rollback. Anonymous direct S3 access returned HTTP 403.
- Live GitHub: an approved push increased the CodeBuild count by exactly one. A signed replay was marked duplicate. The dashboard reported Ready, and dashboard rollback restored A over HTTPS.
- Local: all ten tests, the production build, fixture integration, shell syntax, and Chromium workflows passed. See the [verification record](docs/PROGRESS.md).

```sh
npm test
npm run build
npm --prefix fixture ci
npm run integration
sh -n infra/build.sh
npm run probe
node app/qa/browser.mjs
```

The last two commands require Chromium. Set `CHROME` to its executable when needed.

## Limitations and teardown

The console is a single-operator tool. Use one publisher at a time. A busy webhook returns HTTP 503 for later redelivery. Accepted SHAs remain claimed after failures or restarts, so check the AWS result before retrying manually. The dashboard shows CodeBuild phase events and AWS log links when available. The current IAM policy does not permit raw CloudWatch log reads. Monitor actual usage and charges in the administrator Billing console.

After a webhook demo, disable the repository hook, stop the tunnel and local server, and remove the temporary secret. Preserve the private journal and state. Staging expires after two days, logs after seven days, and published releases remain for rollback.

For authorized stack removal, stop builds and pushes, back up state privately, and verify the exact distribution, OAC, and bucket against the scoped teardown policy. Review a fresh destroy plan using the original inputs. Empty only the confirmed bucket, including any versions or incomplete uploads, then review and apply a fresh saved destroy plan. Confirm resources and charges after AWS reporting catches up.
