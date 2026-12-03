#!/usr/bin/env bash
# ---------------------------------------------------------------------------
#  Studio Immens Quick Order - Print Bridge
#  Installazione su Linux / Raspberry.
# ---------------------------------------------------------------------------
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${HOME}/.local/share/qo-print-bridge"

if ! command -v node >/dev/null 2>&1; then
    echo
    echo "  Node.js non risulta installato."
    echo "  Su Debian/Ubuntu:  sudo apt install nodejs"
    echo "  Oppure da https://nodejs.org (versione 18 o superiore)"
    echo
    exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${NODE_MAJOR}" -lt 18 ]; then
    echo "  Serve Node 18 o superiore (trovato $(node -v))."
    exit 1
fi

echo "  Node rilevato: $(node -v)"

mkdir -p "${TARGET}"
cp -r "${HERE}/bin" "${TARGET}/"
[ -f "${HERE}/package.json" ] && cp "${HERE}/package.json" "${TARGET}/"

chmod +x "${TARGET}/bin/qo-print-bridge.js"

echo
echo "  Ponte installato in: ${TARGET}"

# Comando globale comodo
LINK="${HOME}/.local/bin/qo-print-bridge"
mkdir -p "${HOME}/.local/bin"
cat > "${LINK}" <<EOF
#!/usr/bin/env bash
exec node "${TARGET}/bin/qo-print-bridge.js" "\$@"
EOF
chmod +x "${LINK}"
echo "  Comando: qo-print-bridge  (in ${LINK})"
echo

read -r -p "  Indirizzo del sito (es. https://natillabistrot.it): " SITEURL
if [ -z "${SITEURL}" ]; then
    echo "  Nessun indirizzo: installazione annullata."
    exit 1
fi

read -r -p "  Codice di accoppiamento (Gestione > Stampanti > Ponti di stampa): " PAIRCODE

node "${TARGET}/bin/qo-print-bridge.js" --pair --url "${SITEURL}" --code "${PAIRCODE}"

echo
echo "  Avvio:  qo-print-bridge --url ${SITEURL}"
echo "  Servizio automatico: vedi docs/GUIDA-STAMPANTI.md"
echo
