#!/bin/sh
# Site en local, sur ce Mac uniquement : http://localhost:8000
# Sert une COPIE des seuls fichiers publics : jamais .env.local ni les clés.
set -e
cd "$(dirname "$0")/.."
copie=$(mktemp -d)
trap 'rm -rf "$copie"' EXIT
trap 'exit 0' INT TERM
cp -R ./*.html sw-video.js css js "$copie"
echo "http://localhost:8000 (Ctrl+C pour arrêter)"
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$copie"
