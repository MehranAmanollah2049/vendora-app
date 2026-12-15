#!/usr/bin/env bash
# Print one slice of the docs instead of a whole file, so agents read only
# what they need (the PRD is far too long to read whole).
#
#   bash scripts/doc.sh prd 7.3     PRD section 7.3 (subsections included)
#   bash scripts/doc.sh prd D11     one row of the decisions table
#   bash scripts/doc.sh prd toc     PRD headings with line numbers
#   bash scripts/doc.sh task 8C     one task from docs/tasks/*/task.md
set -euo pipefail
cd "$(dirname "$0")/.."

PRD=docs/PRD.md
kind="${1:-}"
id="${2:-}"

usage() {
  sed -n '5,8p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
}

[ -n "$id" ] || usage

case "$kind" in
  prd)
    if [ "$id" = "toc" ]; then
      grep -n '^#\{2,3\} ' "$PRD"
    elif [[ "$id" =~ ^D[0-9]+$ ]]; then
      grep -n "^| $id " "$PRD" || { echo "No decision $id in $PRD" >&2; exit 1; }
    else
      # Section "7" is a "## 7." heading; "7.3" is a "### 7.3" heading.
      # Print from it up to the next heading of the same or a higher level.
      awk -v id="$id" '
        function level(line) { match(line, /^#+/); return RLENGTH }
        /^#{2,3} / {
          split($0, parts, " ")
          num = parts[2]; sub(/\.$/, "", num)
          if (printing && level($0) <= start) exit
          if (!printing && (num "") == (id "")) { printing = 1; start = level($0) }
        }
        printing { printf "%d: %s\n", NR, $0 }
      ' "$PRD" | grep . || { echo "No section $id in $PRD (try: prd toc)" >&2; exit 1; }
    fi
    ;;
  task)
    file=$(grep -l "^## Task $id:" docs/tasks/*/task.md | head -1 || true)
    [ -n "$file" ] || { echo "No task $id in docs/tasks" >&2; exit 1; }
    echo "# $file"
    # Stop at the next "## " heading or the "---" rule that ends the task.
    awk -v id="$id" '
      /^## / { if (printing) exit; if (index($0, "## Task " id ":") == 1) printing = 1 }
      printing && /^---$/ { exit }
      printing { printf "%d: %s\n", NR, $0 }
    ' "$file"
    ;;
  *)
    usage
    ;;
esac
