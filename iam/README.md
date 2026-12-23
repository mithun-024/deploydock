# Day 1 provisioning review

The account-specific policies in .local/iam-review.97sXTP passed IAM Access Analyzer with zero findings in the owner’s terminal. Their contents match the reviewed templates after account substitution. The sample-account templates are not attachment files. No live plan or provider-backed validation has been completed.

**⚠️ This policy contains admin-equivalent permissions. Confirm this is intentional.** The sensitive action is `iam:PutRolePolicy` in `BoundedBuildRole`. The statement limits inline policy writes and role creation to one role with an externally managed permissions boundary. This is a high-risk action classification. The draft grants no account-wide administrator policy. Check all existing user and group grants as well. A separate broad grant could bypass these restrictions.

## Review sequence

1. Run `sh scripts/review-iam.sh` in the repository root with AWS connectivity. It verifies that profile deploydock resolves to IAM user deploydock-dev and replaces the sample 123456789012 with the STS account in a fresh ignored directory. It runs IAM Access Analyzer on both rendered identity policies. It does not attach anything. Set REVIEW_PROFILE to an existing authorized reviewer profile if the user lacks access-analyzer:ValidatePolicy. Resolve all findings. Never attach the sample templates.
2. Have an IAM administrator review the rendered files. Reserve the exact bucket, role, log group, project and function names for this stack. Check for existing resources and untrusted grants to the role ARN. The administrator must create the rendered build-boundary.json as a customer managed policy named DeployDockDay1BuildBoundary at the root path. Keep version management with the administrator. It is a ceiling for CodeBuild, never a grant to deploydock-dev.
3. After review, the administrator can create a separate customer managed policy from the rendered provision-day1.json for temporary use by deploydock-dev. The document exceeds the IAM user inline policy quota. Remove provisioning access after use. There is no permission to change the boundary, modify trust after creation or pass arbitrary roles.
4. For a **new, empty stack only**, copy iam/day1_override.tf to infra/day1_override.tf before planning. Keep it with the stack thereafter. The existing random bucket prefix would not match the exact ARNs. This override also makes Terraform specify the required boundary on role creation. Do not use it to rename existing infrastructure. Review any name collision before proceeding.
5. With AWS_PROFILE=deploydock and AWS_REGION=us-east-1, run scripts/preflight.sh via sh. Validate the actual plan for mithun-024/deploydock-test-app before applying. Confirm it creates only expected resources and no replacements. Keep state, plans and JSON exports private. A successful Access Analyzer check does not prove that a Terraform apply will succeed.

## Scope and residual risks

- The policy targets initial create and refresh. Build execution, object data reads and writes, release switching, routine updates and destroy are separate. Arrange a scoped teardown identity before creating resources. Never fall back to AdministratorAccess to resolve a denial.
- S3 metadata calls reflect [AWS provider 6.75.0 bucket refresh](https://github.com/hashicorp/terraform-provider-aws/blob/v6.75.0/internal/service/s3/bucket.go). ListBucket supports HeadBucket and also exposes key names. PutBucketPolicy and PutBucketPublicAccessBlock are sensitive. Keep account-level S3 Block Public Access enabled independently. Bucket policy grants can allow indirect access. Review the OAC source distribution and releases prefix.
- [CloudFront creation and lookup APIs](https://docs.aws.amazon.com/service-authorization/latest/reference/list_cloudfront.html) and regional DescribeLogGroups require wildcard resources. Distribution and function creation require Project=DeployDock. CloudFront can allocate multiple IDs and the Project tag can be applied to other distributions, so this is not an enforced single-distribution limit. OAC reads are account-scoped. The [managed cache policy](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html) is scoped by ID. CloudFront and IAM are global services.
- The operator can choose initial role trust and build configuration. Confirm CodeBuild-only trust, the exact project SourceArn, one concurrent build, ten-minute timeout and seven-day log retention. The [boundary](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html) limits identity-based permissions to log streams and stage uploads. Do not grant additional direct resource policies to role sessions.

## Validation permission missing

If ValidatePolicy returns AccessDeniedException, an IAM administrator can review iam/validate-policy.json and grant that single regional action to deploydock-dev. Policy was NOT validated — manual review required before attachment. ValidatePolicy does not support resource-level scoping, so the wildcard Resource is required. The policy grants no provisioning or policy attachment permissions.

Alternatively, use an existing authorized reviewer profile with REVIEW_PROFILE=YOUR_REVIEWER_PROFILE sh scripts/review-iam.sh. The script still checks the deploydock identity and uses the reviewer only for validation. After the grant, rerun sh scripts/review-iam.sh.

AWS action reference https://docs.aws.amazon.com/service-authorization/latest/reference/list_accessanalyzer.html
