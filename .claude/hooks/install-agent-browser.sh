#!/usr/bin/env bash
# Prépare le CLI agent-browser au démarrage d'une session Claude Code.
# Le skill .claude/skills/agent-browser n'est qu'une porte d'entrée : il a besoin du CLI.
set -euo pipefail

VERSION="0.45.1"

if ! command -v agent-browser >/dev/null 2>&1; then
  npm install -g "agent-browser@${VERSION}" >/dev/null 2>&1 || {
    echo "agent-browser : installation impossible (réseau ?). Le skill restera inutilisable." >&2
    exit 0
  }
fi

# Dans le conteneur cloud, Chromium est déjà installé : on l'utilise au lieu d'en
# télécharger un autre. Sur un poste local, agent-browser trouve Chrome tout seul
# (ou `agent-browser install` le télécharge).
if [ -x /opt/pw-browsers/chromium ] && [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export AGENT_BROWSER_EXECUTABLE_PATH=/opt/pw-browsers/chromium" >> "$CLAUDE_ENV_FILE"
fi
