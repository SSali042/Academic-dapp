#!/bin/bash
# ─────────────────────────────────────────────
# Security audit with Slither (Module 13 bonus)
# Usage: chmod +x scripts/audit.sh && ./scripts/audit.sh
# Prerequisite: pip install slither-analyzer --break-system-packages
# ─────────────────────────────────────────────

echo "╔══════════════════════════════════════════╗"
echo "║   AcademicDApp — Slither Security Audit  ║"
echo "╚══════════════════════════════════════════╝"
echo ""

if ! command -v slither &> /dev/null; then
  echo "❌ Slither not found. Install with:"
  echo "   pip install slither-analyzer --break-system-packages"
  exit 1
fi

mkdir -p audit-reports

for contract in contracts/*.sol; do
  name=$(basename "$contract" .sol)
  echo "🔬 Auditing $name..."
  slither "$contract" \
    --solc-remaps "@openzeppelin=node_modules/@openzeppelin" \
    --json "audit-reports/${name}.json" \
    2>&1 | tee "audit-reports/${name}.txt"
  echo ""
done

echo "✅ Audit complete. Reports in ./audit-reports/"
