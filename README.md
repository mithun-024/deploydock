# DeployDock

A personal deployment platform for trusted static sites and React/Vite projects. The MVP has a local demo and an opt-in AWS operator console. The test fixture is live on [CloudFront](https://d1g47dxdwad7uy.cloudfront.net/). CodeBuild deployment, HTTPS verification, dashboard rollback, and a signed GitHub push have been exercised on that stack. The demo webhook and temporary tunnel are disabled. See [progress](docs/PROGRESS.md).

## Run locally

Use Node 22.12+ with npm. Install the server and test dependencies from the root lockfile. The fixture and dashboard have separate lockfiles.

```sh
npm ci
npm test
npm --prefix fixture ci
npm run integration
# With Chromium installed, set CHROME to its executable if needed
npm run probe
```

The integration test builds React, stages the output in memory, runs the viewer-request function, and checks content hashes, nested navigation and bundled asset paths. The browser probe additionally checks rendered text over loopback.

## Day 1 connectivity check

The [platform repository](https://github.com/mithun-024/deploydock) holds this engine. The [test app](https://github.com/mithun-024/deploydock-test-app) is the build source. Confirm its default branch, review the commit and check the build mode before applying.

With the deploydock profile signed in, run `sh scripts/preflight.sh` from this directory. It checks non-root STS access, initializes and validates Terraform, queries GitHub HEADs and, if those pass, installs the SDK and verifies its access. It never plans, applies, pushes or starts a build. It writes local dependency files. For offline checks only, run `sh scripts/test-terraform.sh`. That validates the inputs and buildspec in isolation, without checking provider schemas.

## First AWS deployment
Review the [Day 1 IAM drafts and required new-stack override](iam/README.md) before planning with the limited provisioning identity. The provisioning policy excludes deploy, rollback and destroy.

Use a dedicated development account or role. Remain on the Free Plan. Check the credits page and configure a $5 actual-spend alert and a $20 forecast alert in Billing before experimenting. Alerts can lag, and credits can obscure charges. Monitor gross usage too. Never approve an account upgrade.

A small Linux CodeBuild worker runs on demand for up to ten minutes per build, with one concurrent job. At [the AWS example price](https://aws.amazon.com/codebuild/pricing/) of $0.005/minute, twenty five-minute builds cost about $0.50 before allowances. Reserve $1–$3 total for a small four-day test with modest logs, a few hundred MB of artifacts and under 1 GB of traffic. Public traffic, large logs or repeated builds can exceed this estimate. No NAT gateway, dedicated server or paid domain is required.

1. Install [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) and [Terraform](https://developer.hashicorp.com/terraform/install) 1.6+. With AWS CLI 2.32+ and a supported non-root console identity, use [browser login](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html). Select us-east-1. For an existing IAM Identity Center profile use aws sso login instead. Keep credentials in your home directory. Never paste them into chat.
2. Use a scoped provisioning role for the resources in infra/main.tf, including permission to pass the build role to CodeBuild. Check the account in the browser. The CLI below suppresses identity details. If the account restricts a service, stop and investigate the restriction.
3. Choose a trusted public GitHub repo. Vite mode requires a root package-lock.json, npm run build and dist/index.html. Static mode publishes only public/ with an index.html. To use the included probe, publish **only the contents of fixture/** as the repo root, excluding node_modules and dist. Use a reviewed full commit SHA. Treat all dependencies as trusted code.

```sh
export AWS_PROFILE=deploydock AWS_REGION=us-east-1
aws login --profile deploydock
aws sts get-caller-identity --region us-east-1 >/dev/null
npm install
npm run dock -- check
terraform -chdir=infra fmt -check
terraform -chdir=infra init
terraform -chdir=infra validate
export TF_VAR_repository=mithun-024/deploydock-test-app TF_VAR_mode=vite
terraform -chdir=infra plan -out=review.tfplan
```

Review resource names, role permissions, region, bucket privacy, build timeout and concurrency. The next command provisions the reviewed plan and may incur costs. Keep Terraform state private and backed up. Commit the generated provider lockfile and npm lockfile after review.

```sh
terraform -chdir=infra apply review.tfplan
npm run dock -- deploy FULL_SHA_A
npm run dock -- history
npm run dock -- deploy FULL_SHA_B
npm run dock -- rollback RELEASE_ID_A
npm run dock -- verify RELEASE_ID_A
```

Use two commits with visibly different content. Capture the URL and release IDs. In a private browser window check the root, refresh a nested Vite route, and inspect the JS and CSS responses. Confirm that the direct S3 object URL denies anonymous reads. Check CodeBuild history for exactly two builds. Record results in docs/PROGRESS.md. A verification timeout can mean the router already changed. Retry verify before taking further action. Use rollback to reselect a known good release.

## Cleanup

For a demo shutdown, disable the repository webhook, stop the HTTPS tunnel and loopback server, and remove the temporary webhook secret. Retain the private push journal and Terraform state. Published releases and manifests remain in S3 for rollback. Terraform stages expire after two days and build logs after seven days.

For authorized stack teardown only, stop new pushes and builds and wait for active operations to finish. Verify the `deploydock` operator and the scope of the teardown policy, including the actual CloudFront distribution and OAC. Back up state and any release data privately. Generate a fresh `terraform -chdir=infra plan -destroy` with the original input values, and check that it targets only the intended Day 1 stack. The nonempty bucket must be emptied explicitly before destruction. Confirm the exact bucket and use the console to remove its contents, including any versions or incomplete uploads if present. Review a fresh saved destroy plan after that and apply it only with authorization. CloudFront disablement and deletion can take several minutes. Recheck retained resources and charges in the administrator Billing console. Removing an IAM policy attachment is a separate administrator action after cleanup.


[Architecture](docs/ARCHITECTURE.md) · [Decisions](docs/DECISIONS.md) · [Roadmap](docs/ROADMAP.md)

## Initialize the two repositories and review the plan

With GitHub write access in a network-enabled terminal, run sh scripts/bootstrap-repos.sh. It runs local tests, creates isolated checkouts in .local, and publishes main only when the target repository has no refs. It includes only allowlisted project source files. Existing repositories are skipped.

Then run sh scripts/plan-day1.sh. It uses the deploydock profile and the trusted test app, verifies Terraform, and saves a private binary plan plus JSON under .local. It prints resource actions and never applies. Share the action summary for review. Keep complete plan files private. The provisioning policy excludes build execution and teardown, so those permissions require separate review before the end-to-end deployment.

## Phase 2 local workspace

From the project root run `npm ci`, then `npm run dev` and open http://127.0.0.1:4173. The command installs the console's pinned dependencies, type-checks, builds and starts the loopback server. Node 22.12+ is required. Use the wordmark to visit the landing page. Import the trusted fixture from the project index, review its fixed Vite configuration, and deploy locally. A completed run offers redeploy and simulated failure. Open an earlier successful run to switch local production back to it.

Projects and simulation history persist in .local/console/demo.json. Use one server per state directory. The backend serves compiled assets and server-sent events, never runs imported commands, and accepts only the reviewed public fixture and main branch. Environment configuration stores names only. Local usage derives from recorded runs. No AWS account access is required.

GitHub identity is optional. Register a GitHub OAuth app with callback http://127.0.0.1:4173/auth/callback and supply GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in the server environment. The callback exchanges the code server-side and issues an expiring local session. Sign-in identifies the visitor within this single-user demo. It grants no cloud permissions. Real multi-user isolation and cloud deployment integration remain future work.

Run `npm run build` for TypeScript and Vite. Run `node app/qa/browser.mjs` after building for the Chromium workflow test. Set CHROME to a Chromium executable if Playwright's matching browser is unavailable. QA uses temporary state, captures screenshots under .local/phase2-shots, and exercises rollback without touching the user's projects.

### Phase 3 · AWS dashboard

From the project root, run `AWS_PROFILE=deploydock DEPLOYDOCK_MODE=aws npm run dev` and open http://127.0.0.1:4173. Use the existing IAM operator session. AWS mode is an opt-in loopback operator tool. Keep only one active publisher and avoid running CLI deploys alongside the dashboard. If GitHub OAuth is configured, mutations also require the repository owner's GitHub session.

The AWS workspace lists reviewed manifests from S3 and reads the current CloudFront router. Deploy pins the reviewed main revision, and rollback targets a reviewed release already recorded in S3. Successful releases persist in S3. The dashboard streams CodeBuild phase events for operations started in the current server process and links to the AWS log console when available. Full CloudWatch output requires separate log access. Plain `npm run dev` continues to use the local demo.

### Phase 4 · GitHub push deployment

- Use an existing public HTTPS reverse proxy and forward only POST /api/github/webhook to the server on 127.0.0.1:4173. Set the upstream Host to 127.0.0.1:4173 and preserve the raw request body and GitHub headers. Keep the dashboard and its other API paths private. The Day 1 CloudFront site serves release files and is not the webhook endpoint.
- In mithun-024/deploydock-test-app, create a repository webhook with that public URL, application/json, SSL verification enabled, and push events only. Set a strong shared secret. Supply the same value privately to the server as DEPLOYDOCK_WEBHOOK_SECRET, never in frontend configuration or Git.
- Start the Phase 3 AWS workspace with DEPLOYDOCK_APPROVED_PUSH_SHAS set server-side to a space-separated list of reviewed full SHAs. Only an owner push to main whose SHA matches the current GitHub branch can deploy. Deployments already recorded as releases or accepted by the webhook are skipped.
- Run one publisher. A busy or unavailable AWS workspace responds with 503 before accepting new work. Redeliver it from GitHub after the workspace is ready. Keep .local/github-push private and persistent. An accepted SHA stays claimed even after a failure or restart, so inspect the AWS result before any manual retry. The existing manual deployment and rollback workflows are unchanged. Previously accepted releases remain visible when the webhook secret is removed, as long as the private journal is preserved.

See GitHub's [webhook signature validation guide](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries).
