#!/bin/bash
# Doble clic en este archivo (en el Finder) para actualizar el catálogo en tu Mac.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Necesitas Node.js para actualizar el catálogo desde el Mac."
  echo "Instálalo desde https://nodejs.org (versión LTS) y vuelve a hacer doble clic aquí."
  read -n 1 -s -r -p "Pulsa una tecla para cerrar…"; exit 1
fi
node scripts/update.mjs "$@"
echo ""
read -n 1 -s -r -p "Hecho. Recarga la app en el navegador. Pulsa una tecla para cerrar…"
