#!/usr/bin/env bash
# Compare au pixel les captures mobiles (iPhone, iPad portrait) avant / après les changements
# non committés. Usage : comparer-mobile.sh <dossier-de-travail>
# Met les changements de côté (git stash), capture, les remet, capture, compare.
set -u
DIR=${1:?dossier}; HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$DIR/avant" "$DIR/apres"
git diff --quiet && git diff --cached --quiet && { echo "Aucun changement à comparer."; exit 0; }
git stash -q || exit 1
npx vite build >/dev/null 2>&1 && node "$HERE/captures.cjs" "$DIR/avant" mobile >/dev/null
git stash pop -q || { echo "ÉCHEC du git stash pop : récupérer avec git stash list"; exit 1; }
npx vite build >/dev/null 2>&1 && node "$HERE/captures.cjs" "$DIR/apres" mobile >/dev/null
diffs=0
for f in "$DIR"/avant/*.png; do
  n=$(basename "$f")
  if cmp -s "$f" "$DIR/apres/$n"; then echo "identique  $n"; else echo "DIFFÉRENT  $n"; diffs=$((diffs+1)); fi
done
echo "$diffs capture(s) différente(s)"
