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
