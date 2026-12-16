#!/usr/bin/env bash
# Secret scan of the whole git history with a pinned, checksum-verified gitleaks binary
# (the gitleaks GitHub Action needs a paid licence for organisations).
set -euo pipefail
version=8.30.1
sum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
tmp="${RUNNER_TEMP:-$(mktemp -d)}"
curl -fsSL -o "$tmp/gitleaks.tgz" "https://github.com/gitleaks/gitleaks/releases/download/v${version}/gitleaks_${version}_linux_x64.tar.gz"
echo "${sum}  $tmp/gitleaks.tgz" | sha256sum -c -
tar -xzf "$tmp/gitleaks.tgz" -C "$tmp" gitleaks
"$tmp/gitleaks" git --redact --no-banner --verbose .
