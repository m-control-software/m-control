#!/usr/bin/env bash
# m-control installation script for Linux/macOS: the first install and every
# update. Mirrors scripts/install.ps1:
#   1. Check Node and pnpm, before anything is changed
#   2. Build the commit and install it as a version of its own (scripts/install.mjs)
#
# Usage: ./scripts/install.sh   (from anywhere; resolves the repo from itself)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
BIN_DIR="${M_CONTROL_BIN_DIR:-$HOME/.local/bin}"

echo "=== m-control Installer ==="
echo "Repo root: $REPO_ROOT"
echo ""

if ! command -v node >/dev/null 2>&1; then
  NODE_NEEDED="$(sed -n 's/.*"node": ">=\(.*\)".*/\1/p' "$REPO_ROOT/package.json")"
  echo "FAIL Node.js not found. Install Node.js $NODE_NEEDED or newer first."
  exit 1
fi
node "$SCRIPT_DIR/check-node.mjs"
node "$SCRIPT_DIR/check-pnpm.mjs"

echo ""
echo "Installing to: $HOME/.m-control"
node "$SCRIPT_DIR/install.mjs"

case ":$PATH:" in
  *":$BIN_DIR:"*) echo "OK $BIN_DIR already in PATH" ;;
  *)
    echo "IMPORTANT: $BIN_DIR is not in PATH. Add this to your shell profile:"
    echo "  export PATH=\"$BIN_DIR:\$PATH\""
    ;;
esac

echo ""
echo "=== Installation Complete! ==="
echo ""
echo "Next steps:"
echo "  1. Run 'mctl doctor' - it shows the version, and every tool's missing required config"
echo "  2. Add those keys under \"tools\" in: $HOME/.m-control/config.json (each tool's README lists its keys)"
echo "If this version does not work for you: 'mctl rollback' goes back to the one before it."
echo ""
