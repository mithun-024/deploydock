# DeployDock engineering guide

Start with docs/PROGRESS.md. Update it and docs/DECISIONS.md as milestones change.
Work in small tested commits. Preserve the owner's edits. Check staged paths before committing.
Never print or commit credentials, session data, .env files, local AWS configuration, Terraform state or plans.

Use us-east-1 and a named non-root profile. Stay on the Free Plan. Keep development below $25.
Explain resources and costs before provisioning. Review the actual plan and stop on upgrade prompts.
Only build reviewed, owner-trusted commits. Never give builds permission to publish production releases.
Label local simulations separately from CloudFront HTTPS checks. Record evidence without secrets.

Run npm test, npm run integration, sh -n infra/build.sh and Terraform fmt/validate as applicable.
Run npm run probe when Chromium and loopback networking are available. Keep the fixture independently installable.
Follow the Siteinspire direction in docs/DECISIONS.md. Use genuine data in the dashboard.

Phase 2 uses app/ for the React console and local/ for the loopback simulation service. Preserve the independent fixture. Never execute imported repository commands on the host. Keep OAuth credentials server-side and simulated records under .local/console. Test browser workflows against a separate temporary state directory.
