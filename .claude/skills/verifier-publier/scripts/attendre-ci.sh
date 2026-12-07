#!/usr/bin/env bash
# Attend la fin des 2 workflows (Tests, Déploiement) du commit HEAD et affiche leur résultat.
# Sort en erreur si l'un n'est pas « success ». Délai max : 15 min.
set -u
S=$(git rev-parse --short=7 HEAD)
q="[.[]|select(.headSha[0:7]==\"$S\" and .status==\"completed\")]|length"
for _ in $(seq 1 90); do
  [ "$(gh run list --limit 6 --json headSha,status -q "$q" 2>/dev/null)" = "2" ] && break
  sleep 10
done
gh run list --limit 6 --json conclusion,name,headSha,databaseId \
  -q ".[] | select(.headSha[0:7]==\"$S\") | [.name, .conclusion, .headSha[0:7], .databaseId] | @tsv"
[ "$(gh run list --limit 6 --json headSha,conclusion -q "[.[]|select(.headSha[0:7]==\"$S\" and .conclusion==\"success\")]|length")" = "2" ]
