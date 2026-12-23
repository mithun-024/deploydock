variable "repository" {
  description = "Trusted public GitHub owner/repository"
  type        = string
  validation {
    condition     = can(regex("^[A-Za-z0-9-]+/[A-Za-z0-9_-][A-Za-z0-9_.-]*$", var.repository))
    error_message = "Supply owner/repo only."
  }
}

variable "mode" {
  type    = string
  default = "vite"
  validation {
    condition     = contains(["vite", "static"], var.mode)
    error_message = "Choose vite or static."
  }
}

locals {
  buildspec = yamlencode({
    version = "0.2"
    phases = {
      install = { "runtime-versions" = { nodejs = "22" } }
      build   = { commands = [file("${path.module}/build.sh")] }
    }
  })
}
