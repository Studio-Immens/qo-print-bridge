#!/usr/bin/env bash
# ---------------------------------------------------------------------------
#  Studio Immens Quick Order - Print Bridge
#  Installazione su Linux / Raspberry.
#
#  Un solo comando. Se manca Node.js prova a installarlo, poi chiede solo
#  l'indirizzo del sito e il codice di accoppiamento.
# ---------------------------------------------------------------------------
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${HOME}/.local/share/qo-print-bridge"
SERVICE_DIR="${HOME}/.config/systemd/user"

azzurro() { printf '\033[36m%s\033[0m\n' "$*"; }
rosso()   { printf '\033[31m%s\033[0m\n' "$*"; }

# ---------------------------------------------------------------- Node.js
if ! command -v node >/dev/null 2>&1; then
    azzurro "Node.js non trovato: provo a installarlo."
    if command -v apt >/dev/null 2>&1; then
        sudo apt update -qq && sudo apt install -y nodejs || true
    elif command -v dnf >/dev/null 2>&1; then
        sudo dnf install -y nodejs || true
    elif command -v pacman >/dev/null 2>&1; then
        sudo pacman -S --noconfirm nodejs || true
    fi
fi

if ! command -v node >/dev/null 2>&1; then
    rosso "Node.js non e' disponibile."
    echo "  Installalo da https://nodejs.org (versione 18 o superiore) e rilancia questo comando."
    exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${NODE_MAJOR}" -lt 18 ]; then
    rosso "Serve Node 18 o superiore (trovato $(node -v))."
    exit 1
fi
azzurro "Node.js: $(node -v)"

# ---------------------------------------------------------------- copia
mkdir -p "${TARGET}"
cp -r "${HERE}/bin" "${TARGET}/"
[ -f "${HERE}/package.json" ] && cp "${HERE}/package.json" "${TARGET}/"
[ -d "${HERE}/docs" ] && cp -r "${HERE}/docs" "${TARGET}/"
chmod +x "${TARGET}/bin/qo-print-bridge.js"

mkdir -p "${HOME}/.local/bin"
cat > "${HOME}/.local/bin/qo-print-bridge" <<EOF
#!/usr/bin/env bash
exec node "${TARGET}/bin/qo-print-bridge.js" "\$@"
EOF
chmod +x "${HOME}/.local/bin/qo-print-bridge"

azzurro "Ponte installato in ${TARGET}"

# ---------------------------------------------------------------- permessi USB
if ! id -nG "$USER" | grep -qw lp; then
    echo "  Aggiungo il tuo utente al gruppo 'lp' per usare le stampanti USB."
    sudo usermod -a -G lp "$USER" || true
    NEEDS_RELOGIN=1
fi

# ---------------------------------------------------------------- dati
echo
read -r -p "  Indirizzo del gestionale (es. https://natillabistrot.it): " SITEURL
[ -z "${SITEURL}" ] && { rosso "Nessun indirizzo: annullato."; exit 1; }

cat <<'MSG'

  Ora serve il CODICE DI ACCOPPIAMENTO.

  Nel gestionale apri:  Gestione > Stampanti > Ponti di stampa > Aggiungi ponte
  Compare un codice di 8 lettere. Vale 15 minuti e solo per questo PC.

MSG
read -r -p "  Codice: " PAIRCODE
[ -z "${PAIRCODE}" ] && { rosso "Nessun codice: annullato."; exit 1; }

# ---------------------------------------------------------------- accoppia
node "${TARGET}/bin/qo-print-bridge.js" --pair \
    --url "${SITEURL%/}" --code "${PAIRCODE}" --name "Ponte $(hostname)" || {
    rosso "Accoppiamento non riuscito: controlla indirizzo e codice."
    exit 1
}

# ---------------------------------------------------------------- servizio
mkdir -p "${SERVICE_DIR}"
cat > "${SERVICE_DIR}/qo-print-bridge.service" <<EOF
[Unit]
Description=Quick Order Print Bridge
After=network-online.target

[Service]
ExecStart=%h/.local/bin/qo-print-bridge --url ${SITEURL%/}
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now qo-print-bridge >/dev/null 2>&1 || true

# Il servizio utente deve partire anche senza login grafico
if command -v loginctl >/dev/null 2>&1; then
    sudo loginctl enable-linger "$USER" >/dev/null 2>&1 || true
fi

echo
azzurro "Fatto! Il ponte e' attivo e si riavvia da solo a ogni accensione."
echo "  Stato:         systemctl --user status qo-print-bridge"
echo "  Registro:      journalctl --user -u qo-print-bridge -f"
echo "  Riavvia:       systemctl --user restart qo-print-bridge"
echo

if [ "${NEEDS_RELOGIN:-0}" = "1" ]; then
    rosso "IMPORTANTE: per usare la stampante USB devi uscire e rientrare"
    rosso "           (o riavviare), altrimenti i permessi non valgono."
fi

echo "  Prossimo passo: aggiungi la stampante nel gestionale,"
echo "  Gestione > Stampanti > Nuova stampante, Tipo: Ponte locale (USB/LAN)."
echo
