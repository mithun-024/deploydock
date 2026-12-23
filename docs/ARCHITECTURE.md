# Deployment engine

Day 1 uses a trusted operator CLI as the control plane. Terraform creates one isolated stack for one site. Use separate state for a different site.

```mermaid
flowchart LR
  CLI[Node CLI] -->|StartBuild with pinned SHA| CB[CodeBuild]
  GH[Public GitHub repo] -->|fetch exact commit| CB
  CB -->|write only| ST[S3 stage]
  CB --> CW[CloudWatch Logs]
  ST -->|read with ETag| CLI
  CLI -->|conditional PUT| R[S3 releases]
  CLI -->|manifest last| H[S3 history]
  CLI -->|publish versioned route| F[CloudFront Function]
  U[Browser] -->|HTTPS| CF[CloudFront]
  CF --> F
  F -->|rewritten cache key| CF
  CF -->|signed OAC request| R
```

All three prefixes share one private bucket. Origin Access Control signs requests from the designated distribution. The bucket policy grants it read access only under releases/. A viewer-request function adds the release ID before cache lookup. Root-relative URLs stay on the distribution host. Static directory URLs need a trailing slash. Vite extensionless paths resolve to index.html. Missing JS and CSS never fall back to HTML. Dotted client routes and filenames outside the engine's safe character set are unsupported.

The build role can write staging objects and logs. It cannot publish a function or modify release files. The CLI polls CodeBuild, bounds output to 1,000 objects and 50 MiB, and creates each release object once. A manifest written last makes a successful release eligible for selection. This is application-level immutability. A privileged administrator can still change S3 objects. A failed copy can leave an unreferenced prefix.

Rollback republishes the router with an earlier manifest. ETags protect function updates against concurrent edits. Propagation is eventual. Serialize operator actions and allow propagation before checking results. The CLI compares the public root, a JS and CSS sample if present, and a Vite deep link against the selected manifest. Old open tabs may need a refresh after a switch. Terraform ignores router code drift because the publisher owns the active pointer.

## Next control plane

Serve the management UI on a separate origin. API Gateway and Lambda will enforce the GitHub owner session and repository allowlist. DynamoDB will store projects, deployment state and usage. EventBridge will deliver CodeBuild terminal events to an idempotent publisher. CloudWatch log polling will provide incremental output. Verify GitHub webhook signatures over raw bytes, deduplicate deliveries and restrict pushes to the configured branch. Never expose credentials to the site or a build. Introduce SQS only if backpressure warrants it.
