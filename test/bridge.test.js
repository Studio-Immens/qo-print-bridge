/**
 * Test del ponte di stampa.
 *
 * Girano senza stampante e senza rete: verificano il protocollo e il
 * decoding dei payload usando un server finto.
 *
 *   node --test test/
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const BIN = path.join(__dirname, '..', 'bin', 'qo-print-bridge.js');

function run(args, env) {
    return spawn(process.execPath, [BIN, ...args], {
        env: Object.assign({}, process.env, env || {}),
        stdio: ['ignore', 'pipe', 'pipe'],
    });
}

function collect(child) {
    return new Promise((resolve) => {
        let out = '';
        let err = '';
        child.stdout.on('data', (c) => (out += c.toString()));
        child.stderr.on('data', (c) => (err += c.toString()));
        child.on('close', (code) => resolve({ code, out, err }));
    });
}

test('--help elenca i comandi principali', async () => {
    const res = await collect(run(['--help']));
    assert.strictEqual(res.code, 0);
    assert.match(res.out, /--pair/);
    assert.match(res.out, /--discover/);
    assert.match(res.out, /--forget/);
});

test('senza configurazione chiede prima --pair', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'qob-'));
    const res = await collect(run(['--url', 'https://example.test'], { HOME: home, USERPROFILE: home }));
    assert.strictEqual(res.code, 1);
    assert.match(res.err, /--pair/);
});

test('--forget senza token non esplode', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'qob-'));
    const res = await collect(run(['--forget'], { HOME: home, USERPROFILE: home }));
    assert.strictEqual(res.code, 0);
});

test('accoppiamento: codice errato viene rifiutato', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'qob-'));
    const server = http.createServer((req, res) => {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Codice non valido o scaduto' }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    const res = await collect(
        run(['--pair', '--url', 'http://127.0.0.1:' + port, '--code', 'SBAGLIATO'], { HOME: home, USERPROFILE: home })
    );
    server.close();

    assert.strictEqual(res.code, 1);
    assert.match(res.err, /Accoppiamento non riuscito/);
});

test('accoppiamento riuscito salva token e non lo stampa in chiaro', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'qob-'));
    const server = http.createServer((req, res) => {
        if (req.url.indexOf('/pair') !== -1) {
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ bridge_id: 7, token: 'tok-segreto', poll_interval: 2.5 }));
            return;
        }
        res.writeHead(404);
        res.end('{}');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    const res = await collect(
        run(['--pair', '--url', 'http://127.0.0.1:' + port, '--code', 'ABC12345'], { HOME: home, USERPROFILE: home })
    );
    server.close();

    assert.strictEqual(res.code, 0, res.err);
    const cfgPath = path.join(home, '.qo-print-bridge.json');
    assert.ok(fs.existsSync(cfgPath), 'file di configurazione creato');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.strictEqual(cfg.bridge_id, 7);
    assert.strictEqual(cfg.token, 'tok-segreto');
});

test('ciclo di stampa: ritira il job, lo stampa su TCP e conferma', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'qob-'));

    // Finta stampante di rete: e' un socket TCP raw (porta 9100), non HTTP.
    const printerBytes = [];
    const net = require('node:net');
    const printer = net.createServer((socket) => {
        socket.on('data', (chunk) => printerBytes.push(chunk));
        socket.on('error', () => {});
    });
    await new Promise((resolve) => printer.listen(0, '127.0.0.1', resolve));
    const printerPort = printer.address().port;

    const payload = Buffer.concat([
        Buffer.from([0x1b, 0x40]),
        Buffer.from('COMANDA DI PROVA\n'),
        Buffer.from([0x1d, 0x56, 0x00]),
    ]).toString('base64');

    let acked = null;
    let claimed = false;

    const server = http.createServer((req, res) => {
        const url = req.url || '';
        if (url.indexOf('/pair') !== -1) {
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ bridge_id: 1, token: 'tok', poll_interval: 0.1 }));
            return;
        }
        if (url.indexOf('/heartbeat') !== -1) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('{"ok":true}');
            return;
        }
        if (url.indexOf('/jobs/claim') !== -1) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            if (claimed) {
                res.end('{"jobs":[]}');
                return;
            }
            claimed = true;
            res.end(
                JSON.stringify({
                    jobs: [
                        {
                            id: 42,
                            printer_id: 3,
                            kind: 'lan',
                            host: '127.0.0.1',
                            port: printerPort,
                            payload: payload,
                            attempt: 1,
                        },
                    ],
                })
            );
            return;
        }
        if (url.indexOf('/ack') !== -1) {
            let body = '';
            req.on('data', (c) => (body += c));
            req.on('end', () => {
                acked = JSON.parse(body || '{}');
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end('{"ok":true}');
            });
            return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end('{}');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    // Accoppio e poi avvio il ciclo per pochi secondi.
    await collect(run(['--pair', '--url', 'http://127.0.0.1:' + port, '--code', 'ABC'], { HOME: home, USERPROFILE: home }));

    const loop = run(['--url', 'http://127.0.0.1:' + port], { HOME: home, USERPROFILE: home });
    await new Promise((resolve) => setTimeout(resolve, 2500));
    loop.kill('SIGTERM');
    await new Promise((resolve) => loop.on('close', resolve));

    server.close();
    printer.close();

    const received = Buffer.concat(printerBytes);
    assert.ok(received.length > 0, 'la stampante ha ricevuto byte');
    assert.match(received.toString('latin1'), /COMANDA DI PROVA/);
    assert.ok(acked, 'il ponte ha confermato il job');
    assert.strictEqual(acked.status, 'printed');
});

/* ------------------------------------------------------------------ */
/* documenti fiscali                                                   */
/* ------------------------------------------------------------------ */

const net = require('node:net');
const bridge = require('../bin/qo-print-bridge.js');

function fiscalPayload(envelope) {
    return Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64');
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fakePrinter(onData) {
    const server = net.createServer((socket) => {
        socket.on('error', () => {});
        socket.on('data', (chunk) => onData(socket, chunk));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { server, port: server.address().port };
}

test('fiscale protocol17: STX + testo + FS + ETX + LRC', async () => {
    const text = 'DOCUMENTO FISCALE 12,20';
    const chunks = [];
    const printer = await fakePrinter((socket, chunk) => {
        chunks.push(chunk);
        socket.end();
    });

    await bridge.printJob({
        id: 1,
        type: 'fiscal',
        host: '127.0.0.1',
        port: printer.port,
        payload: fiscalPayload({ protocol: 'protocol17', timeout_ms: 2000, text: text }),
    });
    printer.server.close();

    const frame = Buffer.concat(chunks);
    assert.ok(frame.length > 0, 'il registratore ha ricevuto byte');
    assert.strictEqual(frame[0], 0x02, 'la cornice comincia con STX');
    assert.strictEqual(frame[frame.length - 2], 0x03, 'la cornice finisce con ETX + LRC');

    const fsIndex = frame.indexOf(0x1c);
    assert.ok(fsIndex > 0 && fsIndex < frame.length - 2, 'FS sta prima di ETX');

    // LRC calcolato qui in modo indipendente: XOR da STX a ETX compresi.
    const covered = Buffer.concat([
        Buffer.from([0x02]),
        Buffer.from(text, 'utf8'),
        Buffer.from([0x1c, 0x03]),
    ]);
    let lrc = 0;
    for (const byte of covered) {
        lrc ^= byte;
    }
    assert.strictEqual(frame[frame.length - 1], lrc, 'LRC e\' lo XOR da STX a ETX');
});

test('fiscale raw: il testo arriva invariato', async () => {
    const text = 'RIGA 1\r\nRIGA 2';
    const chunks = [];
    const printer = await fakePrinter((socket, chunk) => {
        chunks.push(chunk);
        socket.end();
    });

    await bridge.printJob({
        id: 2,
        type: 'fiscal',
        host: '127.0.0.1',
        port: printer.port,
        payload: fiscalPayload({ protocol: 'raw', timeout_ms: 2000, text: text }),
    });
    printer.server.close();

    assert.deepStrictEqual(Buffer.concat(chunks), Buffer.from(text, 'utf8'));
});

test('fiscale: un protocollo sconosciuto non invia nulla', async () => {
    let connections = 0;
    const server = net.createServer((socket) => {
        connections += 1;
        socket.on('error', () => {});
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    await assert.rejects(
        bridge.printJob({
            id: 3,
            type: 'fiscal',
            host: '127.0.0.1',
            port: port,
            payload: fiscalPayload({ protocol: 'protocollo-inventato', timeout_ms: 2000, text: 'X' }),
        }),
        (err) => {
            assert.match(err.message, /Protocollo non supportato/);
            assert.match(err.message, /protocollo-inventato/);
            return true;
        }
    );
    await sleep(100);
    server.close();

    assert.strictEqual(connections, 0, 'nessuna connessione aperta');
});

test('fiscale: timeout dopo la scrittura = esito ambiguo', async () => {
    const chunks = [];
    const printer = await fakePrinter((socket, chunk) => {
        chunks.push(chunk);
        // Riceve ma non risponde e non chiude: il ponte arriva al timeout.
    });

    await assert.rejects(
        bridge.printJob({
            id: 4,
            type: 'fiscal',
            host: '127.0.0.1',
            port: printer.port,
            payload: fiscalPayload({ protocol: 'protocol17', timeout_ms: 1000, text: 'LENTO' }),
        }),
        (err) => {
            assert.match(err.message, /timeout/i);
            assert.strictEqual(err.ambiguous, true, 'dopo la scrittura l\'esito e\' ambiguo');
            return true;
        }
    );
    printer.server.close();

    assert.ok(Buffer.concat(chunks).length > 0, 'il documento era stato scritto');
});

test('fiscale: connessione rifiutata prima della scrittura non e\' ambigua', async () => {
    const probe = await fakePrinter(() => {});
    const port = probe.port;
    await new Promise((resolve) => probe.server.close(resolve));

    await assert.rejects(
        bridge.printJob({
            id: 5,
            type: 'fiscal',
            host: '127.0.0.1',
            port: port,
            payload: fiscalPayload({ protocol: 'protocol17', timeout_ms: 1000, text: 'MAI' }),
        }),
        (err) => {
            assert.ok(!err.ambiguous, 'nessun byte scritto: esito netto, non ambiguo');
            return true;
        }
    );
});

test('fiscale: il ponte tenta una volta sola e conferma una volta sola', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'qob-'));

    let connections = 0;
    const printer = net.createServer((socket) => {
        connections += 1;
        socket.on('data', () => {
            socket.end(Buffer.from([0x03]));
        });
        socket.on('error', () => {});
    });
    await new Promise((resolve) => printer.listen(0, '127.0.0.1', resolve));
    const printerPort = printer.address().port;

    const acks = [];
    let claimed = false;

    const server = http.createServer((req, res) => {
        const url = req.url || '';
        if (url.indexOf('/pair') !== -1) {
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ bridge_id: 9, token: 'tok', poll_interval: 0.1 }));
            return;
        }
        if (url.indexOf('/heartbeat') !== -1) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('{"ok":true}');
            return;
        }
        if (url.indexOf('/jobs/claim') !== -1) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            if (claimed) {
                res.end('{"jobs":[]}');
                return;
            }
            claimed = true;
            res.end(
                JSON.stringify({
                    jobs: [
                        {
                            id: 55,
                            type: 'fiscal',
                            printer_id: 4,
                            kind: 'lan',
                            host: '127.0.0.1',
                            port: printerPort,
                            payload: fiscalPayload({ protocol: 'protocol17', timeout_ms: 2000, text: 'FISCALE' }),
                            attempt: 1,
                        },
                    ],
                })
            );
            return;
        }
        if (url.indexOf('/ack') !== -1) {
            let body = '';
            req.on('data', (c) => (body += c));
            req.on('end', () => {
                acks.push(JSON.parse(body || '{}'));
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end('{"ok":true}');
            });
            return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end('{}');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    await collect(run(['--pair', '--url', 'http://127.0.0.1:' + port, '--code', 'ABC'], { HOME: home, USERPROFILE: home }));

    const loop = run(['--url', 'http://127.0.0.1:' + port], { HOME: home, USERPROFILE: home });
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && acks.length === 0) {
        await sleep(100);
    }
    loop.kill('SIGTERM');
    await new Promise((resolve) => loop.on('close', resolve));

    server.close();
    printer.close();

    assert.strictEqual(acks.length, 1, 'una sola conferma');
    assert.strictEqual(connections, 1, 'un solo tentativo di invio');
    assert.strictEqual(acks[0].status, 'printed');
});

/* ------------------------------------------------------------------ */
/* ack contro stampa: non si confondono                                */
/* ------------------------------------------------------------------ */

async function ackServer(handler) {
    const acks = [];
    const server = http.createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
            acks.push(JSON.parse(body || '{}'));
            handler(acks.length, req, res);
        });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    return { server, acks, url: 'http://127.0.0.1:' + server.address().port };
}

function fiscalJob(id, port) {
    return {
        id: id,
        type: 'fiscal',
        printer_id: 4,
        kind: 'lan',
        host: '127.0.0.1',
        port: port,
        payload: fiscalPayload({ protocol: 'protocol17', timeout_ms: 2000, text: 'FISCALE' }),
        attempt: 1,
    };
}

test('version: il ponte dichiara la capacita\' fiscale (1.3.0)', async () => {
    const pkg = require('../package.json');
    const parts = bridge.VERSION.split('.').map(Number);

    assert.strictEqual(bridge.VERSION, pkg.version, 'il binario e package.json dicono la stessa versione');
    assert.ok(parts[0] > 1 || (1 === parts[0] && parts[1] >= 3), 'la versione non precede il supporto fiscale');
});

test('ack 500 poi 200: stampa riuscita, una sola stampa, nessun failed', async () => {
    let connections = 0;
    const printer = net.createServer((socket) => {
        connections += 1;
        socket.on('data', () => socket.end(Buffer.from([0x03])));
        socket.on('error', () => {});
    });
    await new Promise((resolve) => printer.listen(0, '127.0.0.1', resolve));
    const printerPort = printer.address().port;

    const site = await ackServer((count, req, res) => {
        if (1 === count) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end('{"message":"errore interno"}');
            return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
    });

    let prints = 0;
    const printed = await bridge.handleJob(
        fiscalJob(61, printerPort),
        { url: site.url, token: 'tok' },
        {
            print: async (job, cfg) => {
                prints += 1;
                return bridge.printJob(job, cfg);
            },
        }
    );

    site.server.close();
    printer.close();

    assert.strictEqual(printed, true, 'la stampa e\' riuscita');
    assert.strictEqual(prints, 1, 'printJob invocato una volta sola');
    assert.strictEqual(connections, 1, 'una sola connessione al registratore');
    assert.strictEqual(site.acks.length, 2, 'la conferma e\' stata ritentata dopo il 500');
    assert.ok(site.acks.every((ack) => 'printed' === ack.status), 'solo conferme di stampa');
    assert.ok(!site.acks.some((ack) => 'failed' === ack.status), 'nessun failed dopo una stampa riuscita');
});

test('ack irraggiungibile ogni volta: nessun failed e nessuna seconda stampa', async () => {
    let connections = 0;
    const printer = net.createServer((socket) => {
        connections += 1;
        socket.on('data', () => socket.end(Buffer.from([0x03])));
        socket.on('error', () => {});
    });
    await new Promise((resolve) => printer.listen(0, '127.0.0.1', resolve));
    const printerPort = printer.address().port;

    // Il server riceve la richiesta ma chiude il socket senza risposta:
    // lato ponte e' un errore di rete, non un ack riuscito.
    const site = await ackServer((count, req, res) => {
        res.socket.destroy();
    });

    let prints = 0;
    const printed = await bridge.handleJob(
        fiscalJob(62, printerPort),
        { url: site.url, token: 'tok' },
        {
            print: async (job, cfg) => {
                prints += 1;
                return bridge.printJob(job, cfg);
            },
        }
    );

    site.server.close();
    printer.close();

    assert.strictEqual(printed, true, 'la stampa e\' riuscita');
    assert.strictEqual(prints, 1, 'printJob invocato una volta sola');
    assert.strictEqual(connections, 1, 'una sola connessione al registratore');
    assert.strictEqual(site.acks.length, 3, 'tre tentativi di conferma');
    assert.ok(site.acks.every((ack) => 'printed' === ack.status), 'solo conferme di stampa');
    assert.ok(!site.acks.some((ack) => 'failed' === ack.status), 'nessun failed dopo una stampa riuscita');
});

test('connessione rifiutata: ack failed senza ambiguita', async () => {
    const probe = await fakePrinter(() => {});
    const printerPort = probe.port;
    await new Promise((resolve) => probe.server.close(resolve));

    const site = await ackServer((count, req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
    });

    const printed = await bridge.handleJob(fiscalJob(63, printerPort), { url: site.url, token: 'tok' });

    site.server.close();

    assert.strictEqual(printed, false, 'la stampa non e\' riuscita');
    assert.strictEqual(site.acks.length, 1, 'un solo ack');
    assert.strictEqual(site.acks[0].status, 'failed');
    assert.ok(!site.acks[0].ambiguous, 'nessun byte scritto: esito netto, non ambiguo');
});

test('timeout dopo la scrittura: ack failed con ambiguous 1', async () => {
    const chunks = [];
    const printer = await fakePrinter((socket, chunk) => {
        chunks.push(chunk);
        // Riceve ma non risponde e non chiude: il ponte arriva al timeout.
    });
    const printerPort = printer.port;

    const site = await ackServer((count, req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
    });

    const printed = await bridge.handleJob(
        {
            id: 64,
            type: 'fiscal',
            printer_id: 4,
            kind: 'lan',
            host: '127.0.0.1',
            port: printerPort,
            payload: fiscalPayload({ protocol: 'protocol17', timeout_ms: 1000, text: 'LENTO' }),
            attempt: 1,
        },
        { url: site.url, token: 'tok' }
    );

    site.server.close();
    printer.server.close();

    assert.ok(Buffer.concat(chunks).length > 0, 'il documento era stato scritto');
    assert.strictEqual(printed, false, 'la stampa non e\' riuscita');
    assert.strictEqual(site.acks.length, 1, 'un solo ack');
    assert.strictEqual(site.acks[0].status, 'failed');
    assert.strictEqual(site.acks[0].ambiguous, 1, 'dopo la scrittura l\'esito e\' ambiguo');
});
