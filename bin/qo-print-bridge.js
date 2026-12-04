#!/usr/bin/env node
/**
 * Studio Immens Quick Order - Print Bridge
 *
 * Piccolo servizio che gira sul PC (o Raspberry) del locale e collega le
 * stampanti termiche al sito Quick Order.
 *
 * Non ha dipendenze esterne: usa solo i moduli standard di Node, cosi' sul
 * PC del ristorante basta Node installato (niente `npm install`).
 *
 * Flusso:
 *   1. al primo avvio chiede il codice di accoppiamento che il gestionale
 *      mostra in Gestione -> Stampanti -> Ponti di stampa;
 *   2. ottiene un token e lo salva in ~/.qo-print-bridge.json;
 *   3. fa polling dei job, li stampa e conferma l'esito.
 *
 * Uso:
 *   node bin/qo-print-bridge.js --pair --url https://sito --code ABC12345
 *   node bin/qo-print-bridge.js --url https://sito
 *   node bin/qo-print-bridge.js --discover
 *
 * @package Studio-Immens-QO-Print-Bridge
 */

'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const { URL } = require('node:url');

const VERSION = '1.3.0';
const CONFIG_FILE = path.join(os.homedir(), '.qo-print-bridge.json');
const DEFAULT_INTERVAL = 2500;
const MAX_INTERVAL = 30000;
const HTTP_TIMEOUT = 20000;
const HEARTBEAT_EVERY = 30000;
const ACK_ATTEMPTS = 3;
const ACK_RETRY_DELAY = 500;

/* ------------------------------------------------------------------ */
/* configurazione                                                      */
/* ------------------------------------------------------------------ */

function loadConfig() {
    try {
        const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
        const cfg = JSON.parse(raw);
        if (!cfg || typeof cfg !== 'object') {
            return null;
        }
        return cfg;
    } catch (err) {
        return null;
    }
}

function saveConfig(cfg) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { mode: 0o600 });
    return CONFIG_FILE;
}

function normaliseBase(url) {
    return String(url || '').replace(/\/+$/, '');
}

function restUrl(base, route) {
    return normaliseBase(base) + '/wp-json/siqo-bridge/v1' + route;
}

/* ------------------------------------------------------------------ */
/* http                                                               */
/* ------------------------------------------------------------------ */

function request(method, url, body, token) {
    return new Promise((resolve, reject) => {
        let target;
        try {
            target = new URL(url);
        } catch (err) {
            reject(new Error('URL non valido: ' + url));
            return;
        }

        const isHttps = target.protocol === 'https:';
        const client = isHttps ? https : http;
        const payload = body ? JSON.stringify(body) : null;

        const headers = { Accept: 'application/json' };
        if (payload) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = Buffer.byteLength(payload);
        }
        if (token) {
            headers.Authorization = 'Bearer ' + token;
        }

        const req = client.request(
            {
                method: method,
                hostname: target.hostname,
                port: target.port || (isHttps ? 443 : 80),
                path: target.pathname + target.search,
                headers: headers,
                timeout: HTTP_TIMEOUT,
            },
            (res) => {
                const chunks = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('end', () => {
                    const text = Buffer.concat(chunks).toString('utf8');
                    let json = null;
                    try {
                        json = text ? JSON.parse(text) : null;
                    } catch (err) {
                        json = null;
                    }
                    resolve({ status: res.statusCode, body: json, raw: text });
                });
            }
        );

        req.on('timeout', () => {
            req.destroy(new Error('Timeout di rete'));
        });
        req.on('error', reject);
        if (payload) {
            req.write(payload);
        }
        req.end();
    });
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ackOnce(cfg, jobId, body) {
    return request('POST', restUrl(cfg.url, '/jobs/' + jobId + '/ack'), body, cfg.token);
}

/**
 * Conferma `printed` con qualche tentativo e controlla lo stato HTTP.
 *
 * Una stampa riuscita non torna mai indietro: se la conferma non arriva il
 * job resta `processing` sul server e l'operatore lo vede. Qui si ritenta
 * solo la consegna della conferma, mai la stampa. L'ack `printed` e'
 * idempotente lato server (se il job e' gia' `printed` risponde subito), per
 * cui ripeterlo e' sicuro.
 *
 * @returns {Promise<boolean>} vero solo con una risposta 2xx.
 */
async function ackPrinted(cfg, jobId) {
    let last = '';

    for (let attempt = 1; attempt <= ACK_ATTEMPTS; attempt++) {
        if (attempt > 1) {
            await sleep(ACK_RETRY_DELAY);
        }
        try {
            const res = await ackOnce(cfg, jobId, { status: 'printed' });
            if (res.status >= 200 && res.status < 300) {
                return true;
            }
            last = 'risposta HTTP ' + res.status;
        } catch (err) {
            last = err.message;
        }
        log(
            'Conferma di stampa del job #' +
                jobId +
                ' non riuscita (tentativo ' +
                attempt +
                '/' +
                ACK_ATTEMPTS +
                '): ' +
                last
        );
    }

    return false;
}

/**
 * Esegue un job e riporta l'esito senza confondere la stampa con l'ack.
 *
 * - `printJob()` risolto: il job e' stampato. Da quel punto in poi si
 *   ritenta solo la conferma e non si manda mai `failed`, perche' un
 *   `failed` farebbe ritentare la stampa e, per un documento fiscale,
 *   emetterebbe un secondo documento.
 * - `printJob()` fallito: il job non e' stampato e l'ack resta quello di
 *   sempre. Netto (`failed`) prima della scrittura, `ambiguous` dopo.
 *
 * @param {object} job   Job ritirato dal server.
 * @param {object} cfg   Configurazione con `url` e `token`.
 * @param {object} [deps] Iniezione per i test (`print`, `confirmed`).
 * @returns {Promise<boolean>} vero quando la stampa e' riuscita.
 */
async function handleJob(job, cfg, deps) {
    const print = (deps && deps.print) || printJob;
    const confirmed = (deps && deps.confirmed) || ackPrinted;
    const label = 'job #' + job.id + ' (stampante ' + job.printer_id + ')';

    try {
        await print(job, cfg);
    } catch (err) {
        log(label + ' FALLITO: ' + err.message);
        const body = { status: 'failed', error: err.message };
        if (err && err.ambiguous) {
            // Dopo la scrittura il registratore potrebbe aver
            // emesso: il server deve saperlo, non ritentare.
            body.ambiguous = 1;
        }
        await ackOnce(cfg, job.id, body);
        return false;
    }

    if (await confirmed(cfg, job.id)) {
        log(label + ' stampato');
    } else {
        log(
            label +
                ' stampato, ma il server non ha ricevuto la conferma: il job resta in lavorazione e non verra\' ritentato da qui.'
        );
    }

    return true;
}

/* ------------------------------------------------------------------ */
/* stampa                                                              */
/* ------------------------------------------------------------------ */

/**
 * Converte il testo della comanda in ESC/POS.
 *
 * La payload che arriva dal server e' gia' un flusso ESC/POS completo
 * (init + testo + taglio), salvato in base64. Qui si aggiunge solo
 * l'eventuale cambio di codepage per le lettere accentate.
 */
function decodePayload(base64) {
    const raw = Buffer.from(String(base64 || ''), 'base64');
    if (!raw.length) {
        throw new Error('Payload vuoto');
    }
    return raw;
}

/**
 * Stampa su una stampante di rete via raw TCP (porta 9100 di solito).
 */
function printNetwork(buffer, host, port) {
    return new Promise((resolve, reject) => {
        if (!host) {
            reject(new Error('Host stampante mancante'));
            return;
        }

        const socket = net.createConnection({ host: host, port: Number(port) || 9100 });
        socket.setTimeout(15000);

        socket.on('connect', () => {
            socket.write(buffer, (err) => {
                if (err) {
                    socket.destroy();
                    reject(err);
                    return;
                }
                socket.end();
            });
        });
        socket.on('close', () => resolve(true));
        socket.on('timeout', () => {
            socket.destroy();
            reject(new Error('Stampante non risponde (timeout)'));
        });
        socket.on('error', (err) => reject(err));
    });
}

/**
 * Stampa su una stampante USB o locale.
 *
 * - Windows: spooler Win32 in modalita' RAW tramite `raw-print.ps1`
 *   (le termiche vogliono i byte grezzi, non il testo del driver).
 * - Linux/macOS: scrittura diretta sul device (es. /dev/usb/lp0), che per una
 *   termica ESC/POS e' la via piu' affidabile, oppure CUPS con `lp -d <coda>`.
 * - Entrambi: comando personalizzato, se configurato in `~/.qo-print-bridge.json`.
 */
function printLocal(buffer, printerConfig) {
    const { spawnSync } = require('node:child_process');

    const cfg = printerConfig || {};
    const platform = process.platform;

    // 1) Windows: spooler Win32 in modalita' RAW (le termiche vogliono i byte
    //    grezzi, non il testo del driver). Lo script vive accanto al binario.
    if (platform === 'win32') {
        const tmp = path.join(os.tmpdir(), 'qo-ticket-' + Date.now() + '.bin');
        fs.writeFileSync(tmp, buffer);

        const target = cfg.host || cfg.queue || '';
        if (!target) {
            try {
                fs.unlinkSync(tmp);
            } catch (err) {
                /* ignore */
            }
            return Promise.reject(new Error('Nessuna stampante Windows indicata'));
        }

        const script = path.join(__dirname, 'raw-print.ps1');
        if (!fs.existsSync(script)) {
            try {
                fs.unlinkSync(tmp);
            } catch (err) {
                /* ignore */
            }
            return Promise.reject(new Error('Script raw-print.ps1 mancante accanto al ponte'));
        }

        const result = spawnSync(
            'powershell',
            [
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-File',
                script,
                '-PrinterName',
                target,
                '-FilePath',
                tmp,
            ],
            { timeout: 30000 }
        );
        try {
            fs.unlinkSync(tmp);
        } catch (err) {
            /* ignore */
        }

        if (result.error) {
            return Promise.reject(new Error('PowerShell: ' + result.error.message));
        }
        if (result.status !== 0) {
            const err = ((result.stderr || Buffer.from('')).toString('utf8') || (result.stdout || Buffer.from('')).toString('utf8')).trim();
            return Promise.reject(new Error(err || 'Invio RAW a Windows fallito'));
        }
        return Promise.resolve(true);
    }

    // 2) Device diretto (Linux/macOS)
    if (cfg.host && cfg.host.startsWith('/')) {
        try {
            fs.writeFileSync(cfg.host, buffer);
            return Promise.resolve(true);
        } catch (err) {
            return Promise.reject(new Error('Scrittura su ' + cfg.host + ' fallita: ' + err.message));
        }
    }

    // 3) Comando personalizzato configurato dall'utente
    if (cfg.command) {
        const tmp = path.join(os.tmpdir(), 'qo-ticket-' + Date.now() + '.bin');
        fs.writeFileSync(tmp, buffer);
        const result = spawnSync(cfg.command.replace(/\{file\}/g, tmp), {
            shell: true,
            timeout: 20000,
        });
        try {
            fs.unlinkSync(tmp);
        } catch (err) {
            /* ignore */
        }
        if (result.status !== 0) {
            const err = (result.stderr || Buffer.from('')).toString('utf8').trim();
            return Promise.reject(new Error(err || 'Comando di stampa fallito'));
        }
        return Promise.resolve(true);
    }

    // 4) CUPS: coda di stampa per nome
    if (cfg.queue) {
        const tmp = path.join(os.tmpdir(), 'qo-ticket-' + Date.now() + '.bin');
        fs.writeFileSync(tmp, buffer);
        const result = spawnSync('lp', ['-d', cfg.queue, '-o', 'raw', tmp], { timeout: 20000 });
        try {
            fs.unlinkSync(tmp);
        } catch (err) {
            /* ignore */
        }
        if (result.error && result.error.code === 'ENOENT') {
            return Promise.reject(new Error('CUPS (`lp`) non trovato su questo sistema'));
        }
        if (result.status !== 0) {
            const err = (result.stderr || Buffer.from('')).toString('utf8').trim();
            return Promise.reject(new Error(err || 'Invio a CUPS fallito'));
        }
        return Promise.resolve(true);
    }

    return Promise.reject(new Error('Nessun metodo di stampa configurato per questa stampante'));
}

/* ------------------------------------------------------------------ */
/* documenti fiscali                                                   */
/* ------------------------------------------------------------------ */

/*
 * Un documento fiscale non e' una comanda: il ponte non lo interpreta, lo
 * incornicia soltanto. Il testo del documento lo costruisce il gestionale
 * (la logica fiscale resta versionata con il plugin); qui vive solo la
 * messa in cornice del protocollo, che dipende dal modello di registratore.
 *
 * Protocollo 17: STX + testo + FS + ETX + LRC, dove LRC e' lo XOR di ogni
 * byte da STX a ETX compresi. `raw` lascia il testo com'e' per i modelli che
 * accettano uno stream. Un modello nuovo si aggiunge qui, senza toccare
 * `printJob()`.
 */
const FISCAL_STX = 0x02;
const FISCAL_FS = 0x1c;
const FISCAL_ETX = 0x03;
const FISCAL_DEFAULT_TIMEOUT = 8000;

function xorBytes(buffer) {
    let lrc = 0;
    for (const byte of buffer) {
        lrc ^= byte;
    }
    return lrc;
}

const PROTOCOLS = {
    protocol17(text) {
        const body = Buffer.from(String(text || ''), 'utf8');
        const withoutLrc = Buffer.concat([
            Buffer.from([FISCAL_STX]),
            body,
            Buffer.from([FISCAL_FS, FISCAL_ETX]),
        ]);
        return Buffer.concat([withoutLrc, Buffer.from([xorBytes(withoutLrc)])]);
    },
    raw(text) {
        return Buffer.from(String(text || ''), 'utf8');
    },
};

function frameFor(protocol, text) {
    const name = String(protocol || '').trim();
    if (!Object.prototype.hasOwnProperty.call(PROTOCOLS, name)) {
        return null;
    }
    return PROTOCOLS[name](text);
}

function decodeFiscalEnvelope(payload) {
    const raw = Buffer.from(String(payload || ''), 'base64');
    if (!raw.length) {
        throw new Error('Payload fiscale vuoto');
    }
    let envelope;
    try {
        envelope = JSON.parse(raw.toString('utf8'));
    } catch (err) {
        throw new Error('Payload fiscale non valido: non e\' un envelope JSON');
    }
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
        throw new Error('Payload fiscale non valido: atteso un envelope JSON');
    }
    return envelope;
}

/**
 * Invia un documento fiscale al registratore via TCP.
 *
 * L'esito e' onesto: un errore prima di scrivere il primo byte e' un
 * fallimento netto; un timeout (o un errore) dopo la scrittura e' ambiguo,
 * perche' il registratore potrebbe aver ricevuto il documento. In quel caso
 * l'errore porta `ambiguous: true` e il ponte lo dice al server.
 *
 * Il formato della risposta del registratore non e' noto per tutti i modelli:
 * si considerano terminatori ETX (0x03), EOT (0x04) e fine riga. Se il
 * dispositivo non chiude e non manda nessun terminatore, si arriva al timeout
 * (ambiguo). Un modello con un parser di risposta proprio si aggiunge qui.
 */
function printFiscal(job) {
    return new Promise((resolve, reject) => {
        let envelope;
        try {
            envelope = decodeFiscalEnvelope(job.payload);
        } catch (err) {
            reject(err);
            return;
        }

        const protocol = String(envelope.protocol || '').trim();
        const frame = frameFor(protocol, envelope.text);
        if (!frame) {
            reject(new Error('Protocollo non supportato: ' + (protocol || '(vuoto)')));
            return;
        }

        const host = String(job.host || '').trim();
        if (!host) {
            reject(new Error('Host del registratore mancante'));
            return;
        }

        const requested = Number(envelope.timeout_ms);
        const timeout = Math.min(
            30000,
            Math.max(1000, Number.isFinite(requested) && requested > 0 ? requested : FISCAL_DEFAULT_TIMEOUT)
        );

        const socket = net.createConnection({ host: host, port: Number(job.port) || 9100 });
        let written = false;
        let settled = false;

        const finish = (err) => {
            if (settled) {
                return;
            }
            settled = true;
            socket.destroy();
            if (err) {
                if (written) {
                    err.ambiguous = true;
                }
                reject(err);
                return;
            }
            resolve(true);
        };

        socket.setTimeout(timeout);
        socket.on('connect', () => {
            written = true;
            socket.write(frame, (err) => {
                if (err) {
                    finish(err);
                }
            });
        });
        socket.on('data', (chunk) => {
            for (const byte of chunk) {
                if (byte === 0x03 || byte === 0x04 || byte === 0x0a) {
                    finish(null);
                    return;
                }
            }
        });
        socket.on('end', () => {
            if (written) {
                finish(null);
            }
        });
        socket.on('close', () => {
            if (written) {
                finish(null);
            }
        });
        socket.on('timeout', () => {
            finish(new Error('Registratore non risponde (timeout dopo l\'invio)'));
        });
        socket.on('error', (err) => finish(err));
    });
}

async function printJob(job, cfg) {
    if ('fiscal' === String(job && job.type ? job.type : '')) {
        return printFiscal(job);
    }

    const payload = decodePayload(job.payload);

    // Il server dice a quale stampante e' destinato il job: host e' un IP per
    // la rete, un device (`/dev/usb/lp0`), una coda CUPS o un nome Windows.
    const host = String(job.host || '').trim();
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);

    if (isIp) {
        return printNetwork(payload, host, job.port);
    }

    // Device o coda: la configurazione locale puo' aggiungere un comando
    // personalizzato (es. una PowerShell che invia il RAW su Windows).
    const overrides = (cfg && cfg.printers && cfg.printers[String(job.printer_id)]) || {};
    return printLocal(payload, {
        host: host,
        port: job.port,
        kind: job.kind,
        queue: overrides.queue || host,
        command: overrides.command || '',
    });
}

/* ------------------------------------------------------------------ */
/* rilevamento stampanti                                               */
/* ------------------------------------------------------------------ */

/**
 * Elenca le stampanti visibili sul sistema.
 *
 * - Linux: legge /dev/usb/lp*, /dev/lp* e le code CUPS.
 * - Windows: elenca le stampanti installate via PowerShell.
 * - macOS: code CUPS.
 */
function discoverPrinters() {
    const { spawnSync } = require('node:child_process');
    const found = [];

    if (process.platform === 'win32') {
        const result = spawnSync(
            'powershell',
            ['-NoProfile', '-Command', 'Get-Printer | Select-Object -ExpandProperty Name'],
            { timeout: 20000 }
        );
        if (result.status === 0) {
            String(result.stdout || '')
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
                .forEach((name) => found.push({ kind: 'usb', host: name, port: 0, label: name }));
        }
        return found;
    }

    // Device USB diretti (Linux)
    try {
        const devs = fs.readdirSync('/dev');
        devs
            .filter((name) => /^(usb\/lp|usblp|lp)\d+$/.test(name) || name.startsWith('usb/lp'))
            .forEach((name) => found.push({ kind: 'usb', host: '/dev/' + name, port: 0, label: '/dev/' + name }));
    } catch (err) {
        /* /dev non leggibile: ignoro */
    }

    // Code CUPS
    const cups = spawnSync('lpstat', ['-p'], { timeout: 15000 });
    if (cups.status === 0) {
        String(cups.stdout || '')
            .split(/\r?\n/)
            .filter((line) => line.startsWith('printer '))
            .map((line) => line.split(/\s+/)[1])
            .filter(Boolean)
            .forEach((queue) => found.push({ kind: 'usb', host: queue, port: 0, label: queue }));
    }

    return found;
}

/* ------------------------------------------------------------------ */
/* ciclo                                                               */
/* ------------------------------------------------------------------ */

function log(message) {
    const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
    console.log('[' + stamp + '] ' + message);
}

async function pair(baseUrl, code, name) {
    const res = await request('POST', restUrl(baseUrl, '/pair'), {
        code: String(code || '').trim().toUpperCase(),
        name: name || ('Bridge ' + os.hostname()),
        platform: process.platform,
        version: VERSION,
    });

    if (res.status !== 201 || !res.body || !res.body.token) {
        const msg = res.body && res.body.message ? res.body.message : 'risposta ' + res.status;
        throw new Error('Accoppiamento non riuscito: ' + msg);
    }

    saveConfig({
        url: normaliseBase(baseUrl),
        bridge_id: res.body.bridge_id,
        token: res.body.token,
        platform: process.platform,
        version: VERSION,
        paired_at: new Date().toISOString(),
    });

    return res.body;
}

async function loop(ctx) {
    let interval = DEFAULT_INTERVAL;
    let lastHeartbeat = 0;
    let stopping = false;

    const stop = () => {
        stopping = true;
        log('Arresto richiesto, chiudo dopo il job corrente.');
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);

    log('Ponte avviato (v' + VERSION + ') verso ' + ctx.cfg.url);
    log('Intervallo di polling: ' + interval + ' ms');

    while (!stopping) {
        const started = Date.now();

        try {
            if (started - lastHeartbeat > HEARTBEAT_EVERY) {
                lastHeartbeat = started;
                const printers = discoverPrinters();
                await request('POST', restUrl(ctx.cfg.url, '/heartbeat'), {
                    version: VERSION,
                    platform: process.platform,
                    printers: printers.map((p) => ({ online: true })),
                }, ctx.cfg.token);
            }

            const claim = await request('POST', restUrl(ctx.cfg.url, '/jobs/claim'), { limit: 5 }, ctx.cfg.token);

            if (claim.status === 401) {
                throw new Error('Token non valido: rilancia con --pair');
            }
            if (claim.status === 429) {
                interval = Math.min(MAX_INTERVAL, interval * 2);
                log('Rate limit del server, rallento a ' + interval + ' ms');
            } else if (claim.status === 200 && claim.body && Array.isArray(claim.body.jobs)) {
                interval = DEFAULT_INTERVAL;

                for (const job of claim.body.jobs) {
                    if (stopping) {
                        break;
                    }
                    await handleJob(job, ctx.cfg);
                }
            }
        } catch (err) {
            log('Errore: ' + err.message);
            interval = Math.min(MAX_INTERVAL, Math.max(DEFAULT_INTERVAL, interval * 2));
        }

        const elapsed = Date.now() - started;
        const wait = Math.max(250, interval - elapsed);
        await new Promise((resolve) => setTimeout(resolve, wait));
    }

    log('Ponte fermato.');
}

/* ------------------------------------------------------------------ */
/* avvio                                                               */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
    const args = { _: [] };
    for (let i = 2; i < argv.length; i++) {
        const token = argv[i];
        if (!token.startsWith('--')) {
            args._.push(token);
            continue;
        }
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
            args[key] = next;
            i++;
        } else {
            args[key] = true;
        }
    }
    return args;
}

function usage() {
    console.log(
        [
            'Studio Immens Quick Order - Print Bridge v' + VERSION,
            '',
            'Uso:',
            '  qo-print-bridge --pair --url https://sito --code ABC12345 [--name "Cassa sala"]',
            '  qo-print-bridge --url https://sito',
            '  qo-print-bridge --discover',
            '',
            'Opzioni:',
            '  --pair          associa questo PC al gestionale (serve il codice)',
            '  --url           indirizzo del sito (es. https://natillabistrot.it)',
            '  --code          codice di accoppiamento mostrato in Gestione -> Stampanti',
            '  --name          nome di questo ponte (visibile nel gestionale)',
            '  --discover      elenca le stampanti viste da questo PC',
            '  --forget        cancella il token salvato su questo PC',
            '  --help          questo messaggio',
            '',
            'Configurazione salvata in: ' + CONFIG_FILE,
        ].join('\n')
    );
}

async function main() {
    const args = parseArgs(process.argv);

    if (args.help) {
        usage();
        return;
    }

    if (args.forget) {
        try {
            fs.unlinkSync(CONFIG_FILE);
            log('Token cancellato da ' + CONFIG_FILE);
        } catch (err) {
            log('Nessun token da cancellare.');
        }
        return;
    }

    if (args.discover) {
        const found = discoverPrinters();
        if (!found.length) {
            log('Nessuna stampante rilevata su questo PC.');
            return;
        }
        log('Stampanti rilevate:');
        found.forEach((p) => console.log('  - ' + p.label + '  (' + p.kind + ')  -> ' + p.host));
        return;
    }

    const cfg = loadConfig() || {};

    if (args.pair) {
        const url = args.url || cfg.url;
        if (!url) {
            throw new Error('Serve --url (indirizzo del sito)');
        }
        if (!args.code) {
            throw new Error('Serve --code (codice di accoppiamento del gestionale)');
        }
        const out = await pair(url, args.code, args.name);
        log('Accoppiato. Ponte #' + out.bridge_id + ' salvato in ' + CONFIG_FILE);
        log('Ora puoi avviarlo senza --pair.');
        return;
    }

    const url = args.url || cfg.url;
    if (!url) {
        throw new Error('Serve --url (indirizzo del sito) la prima volta');
    }
    if (!cfg.token) {
        throw new Error('Questo PC non e\' ancora associato: lancia prima con --pair --code XXXXXXXX');
    }

    await loop({ cfg: { url: normaliseBase(url), token: cfg.token } });
}

if (require.main === module) {
    main().catch((err) => {
        console.error('ERRORE: ' + err.message);
        process.exitCode = 1;
    });
}

/*
 * Esportato per i test: la cornice di un protocollo e l'invio di un job si
 * provano senza far partire il ciclo di polling. Il binario continua a
 * funzionare da solo quando e' lanciato con `node bin/qo-print-bridge.js`.
 */
module.exports = {
    VERSION: VERSION,
    PROTOCOLS: PROTOCOLS,
    frameFor: frameFor,
    decodeFiscalEnvelope: decodeFiscalEnvelope,
    printFiscal: printFiscal,
    printJob: printJob,
    handleJob: handleJob,
    ackPrinted: ackPrinted,
    xorBytes: xorBytes,
};
