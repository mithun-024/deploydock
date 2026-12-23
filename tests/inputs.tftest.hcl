variables {
  repository = "mithun-024/deploydock-test-app"
}

run "vite_build" {
  command = plan
  assert {
    condition     = var.mode == "vite" && yamldecode(local.buildspec).phases.build.commands[0] == file("build.sh")
    error_message = "Expected the checked-in build script and Vite default."
  }
}

run "static_site" {
  command = plan
  variables { mode = "static" }
}

run "invalid_mode" {
  command = plan
  variables { mode = "docker" }
  expect_failures = [var.mode]
}

run "reject_shell_input" {
  command = plan
  variables { repository = "owner/repo;echo" }
  expect_failures = [var.repository]
}
