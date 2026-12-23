# Copy to infra/day1_override.tf only for a NEW stack after IAM review.
# Replace the provider-generated prefix with one predictable, account-specific name.
resource "aws_s3_bucket" "site" {
  bucket_prefix = null
  bucket        = "deploydock-day1-${data.aws_caller_identity.current.account_id}"
}

resource "aws_iam_role" "build" {
  permissions_boundary = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/DeployDockDay1BuildBoundary"
}
