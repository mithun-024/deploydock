# Decisions

- First prove one trusted public GitHub project with a pinned commit. A Terraform-owned buildspec fetches the commit without a GitHub token. Private repositories and untrusted PRs are excluded.
- Separate build and publish authority. Use random release IDs, conditional S3 writes and a final manifest. Retain successful releases for rollback. Only staging has a time-based expiry because a live deployment can be old.
- Use the distribution hostname and an edge rewrite to preserve root-relative assets. Avoid global 403-to-index fallbacks that hide missing scripts. Keep hosted code off the management origin.
- Use a local operator CLI and polling for the first smoke test. Add authenticated APIs, durable events and usage accounting once the publishing path is proven.
- Design references reviewed on [Siteinspire](https://www.siteinspire.com/) include its [typographic](https://www.siteinspire.com/websites/category/typographic), [minimal](https://www.siteinspire.com/websites/category/minimal) and [unusual layout](https://www.siteinspire.com/websites/category/unusual-layout) collections. Use a strong editorial title, asymmetric whitespace, ruled lists and compact mono execution details. Reserve color for meaningful status or a single action. Pair status with words, provide visible focus, honor reduced motion and collapse columns on narrow screens. The probe is a small visual study. The management UI will use React, TypeScript, Vite and Tailwind.
- Keep the platform repository (mithun-024/deploydock) separate from the authorized build input (mithun-024/deploydock-test-app). Resolve the default branch at preflight and review the pinned SHA before building.
- Day 1 IAM review separates initial provisioning from runtime and teardown. The optional new-stack override in iam/ fixes the resource names and requires an independently controlled CodeBuild permissions boundary. Preserve the existing stack until the draft policies and plan have been reviewed.
- Enabled the reviewed Day 1 name and boundary override after the owner confirmed the managed policies were created. Bootstrap empty repositories using isolated checkouts and explicit source allowlists. Preserve nonempty remotes. Save plans under ignored .local directories and summarize managed resource actions without exposing full plan JSON.

- The network-enabled Day 1 checkpoint saves the reviewed create-only plan privately without applying it. GitHub connectivity and write authentication are tracked separately: reachable empty repositories are not considered published. Account Free Plan, credits and runtime/teardown permissions remain pre-provisioning checks.

- Both repositories are now public on main, with the standalone fixture pinned to ad57dc1b9130207a62043a2270db7e88facb4d8d for the first deployment. Preserve the platform npm lockfile. Do not infer runtime or teardown authority from successful STS or Terraform planning; resolve account-plan visibility and the deployment/cleanup identity before provisioning.

- Runtime publishing belongs to the operator, never the CodeBuild role. Keep runtime and teardown grants separate. Require exact OAC deletion scope after AWS allocates its ID, with administrator cleanup support arranged before provisioning. Do not expand deploydock-dev with IAM policy-management privileges to bypass the observed CreatePolicy denial.

- Preserve the partial Day 1 stack and state after AWS blocked CloudFront distribution creation pending account verification. Resume only after that restriction is resolved, using a newly reviewed plan against existing state. Never upgrade the account to bypass verification. No builds are needed until HTTPS infrastructure exists.

- Serve the local React console and server-sent events from one loopback origin. Simulate the five stages for a pinned, owner-trusted fixture. Preserve the production engine, IAM and Terraform state. Display local release selection separately from cloud verification.
- The console uses horizontal navigation, ruled project rows and a five-layer wireframe drawing. The design references were Siteinspire's typographic and grid collections and its Superlogical feature.

- Use an actual screenshot of the reviewed fixture for local project previews. Match the diagram highlight to the simulated deployment stage, support reduced motion, and keep the local demo indicator visible across routes.

- Treat deploydock-reference.html as the definitive frontend design. Reuse its CSS and canvas terrain logic while preserving existing API-backed project and release behavior. Keep reference sample records out of application state.

- Resume CloudFront provisioning from the nine existing resources. The reviewed plan adds only the distribution and origin bucket policy. Confirm the teardown grant before applying and use billing access approved by the account owner for actual usage.

- Day 1 A → B → A passed against the live distribution. Keep the reviewed initial fixture revision active after the test. The B revision remains on a dedicated fixture branch so fixture main stays pinned. Billing monitoring remains with the account administrator.

- Use the existing loopback console as an opt-in AWS operator UI with the named deploydock profile. Reuse the CLI's publish and verification logic. The trusted repository and revisions are enforced server-side. Keep the local demo independent and use S3 manifests for successful AWS release history.

- Admit GitHub pushes only after raw HMAC verification and an owner, main and reviewed revision check. Persist each accepted SHA before starting AWS work and never retry an uncertain claim automatically. Keep ingress to the webhook path only.

- The live webhook demonstration used an isolated POST-only ingress. Disable the temporary hook and close the tunnel after verification. Leave the original release active and preserve the push journal so previously accepted revisions cannot trigger duplicate builds.

- AWS release history reads the private push journal even while the webhook is disabled. Manual AWS builds require dashboard confirmation. The demo continues to run without AWS access.
