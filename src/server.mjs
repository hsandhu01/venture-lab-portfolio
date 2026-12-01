import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { advance, createRun, exportRun } from './engine/runtime.mjs';
import { proposeScenario } from './authoring.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const failure = (status, message) => Object.assign(new Error(message), { status });
const digest = token => createHash('sha256').update(token).digest('hex');

export function createServer({ database = ':memory:', authoring = { apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL } } = {}) {
  let authoringRequests = 0;
  let authoringBusy = false;
  const db = new DatabaseSync(database);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts (session_id TEXT NOT NULL, command_id TEXT NOT NULL, payload TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(session_id, command_id));`);
  const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  async function body(req) {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw failure(415, 'Use application/json.');
    let buffer = '';
    for await (const chunk of req) {
      buffer += chunk;
      if (Buffer.byteLength(buffer) > 32768) throw failure(413, 'Request too large.');
    }
    try { return JSON.parse(buffer); } catch { throw failure(400, 'Invalid JSON.'); }
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'");
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'POST' && req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) throw failure(403, 'Cross-origin writes are disabled.');
      if (url.pathname === '/api/health' && req.method === 'GET') return json(res, 200, { status: 'ok', runtime: 'authoritative-sqlite', engineVersion: '1.0.0', authoring: Boolean(authoring.apiKey && authoring.model) });
      if (url.pathname === '/api/author' && req.method === 'POST') {
        if (!authoring.apiKey || !authoring.model) throw failure(503, 'Local AI authoring is not configured.');
        if (authoringBusy || authoringRequests >= 10) throw failure(429, 'Local authoring budget reached or a request is already running.');
        const input = await body(req);
        authoringBusy = true; authoringRequests++;
        try {
          const proposal = await proposeScenario(input.prompt, authoring);
          return json(res, 200, proposal);
        } finally { authoringBusy = false; }
      }
      if (url.pathname === '/api/sessions' && req.method === 'POST') {
        if (db.prepare('SELECT count(*) AS n FROM sessions').get().n >= 1000) throw failure(503, 'Local demo session limit reached.');
        const input = await body(req);
        const state = createRun(input.scenario, input.seed);
        const id = randomBytes(16).toString('hex');
        const token = randomBytes(32).toString('hex');
        db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(id, digest(token), JSON.stringify(state));
        return json(res, 201, { id, token, revision: state.day, replay: exportRun(state) });
      }
      const match = url.pathname.match(/^\/api\/sessions\/([a-f0-9]{32})(\/commands)?$/);
      if (match) {
        const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(match[1]);
        const supplied = digest((req.headers.authorization ?? '').replace(/^Bearer /, ''));
        if (!row || !timingSafeEqual(Buffer.from(row.token_hash), Buffer.from(supplied))) throw failure(401, 'Session credentials required.');
        if (req.method === 'GET' && !match[2]) return json(res, 200, { revision: JSON.parse(row.state).day, replay: exportRun(JSON.parse(row.state)) });
        if (req.method !== 'POST' || !match[2]) throw failure(405, 'Method not allowed.');
        const input = await body(req);
        if (typeof input.commandId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(input.commandId)) throw failure(400, 'A valid commandId is required.');
        const payload = JSON.stringify({ revision: input.revision, decision: input.decision });
        db.exec('BEGIN IMMEDIATE');
        let response;
        try {
          const cached = db.prepare('SELECT * FROM receipts WHERE session_id=? AND command_id=?').get(row.id, input.commandId);
          if (cached) {
            if (cached.payload !== payload) throw failure(409, 'Command ID already used with a different payload.');
            response = JSON.parse(cached.response);
          } else {
            // Re-read inside the transaction: a stale revision never applies twice.
            const state = JSON.parse(db.prepare('SELECT state FROM sessions WHERE id=?').get(row.id).state);
            if (state.day !== input.revision) throw failure(409, `Stale revision. Current revision is ${state.day}.`);
            const next = advance(state, input.decision);
            response = { revision: next.day, replay: exportRun(next) };
            db.prepare('UPDATE sessions SET state=? WHERE id=?').run(JSON.stringify(next), row.id);
            db.prepare('INSERT INTO receipts VALUES (?, ?, ?, ?)').run(row.id, input.commandId, payload, JSON.stringify(response));
          }
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        return json(res, 200, response);
      }
      if (url.pathname.startsWith('/api/')) throw failure(404, 'Unknown API route.');
      if (!['GET', 'HEAD'].includes(req.method)) throw failure(405, 'Method not allowed.');
      const requestPath = decodeURIComponent(url.pathname);
      const base = requestPath.startsWith('/engine/') ? path.join(root, 'engine') : path.join(root, 'web');
      const relative = requestPath.startsWith('/engine/') ? requestPath.slice(8) : requestPath === '/' ? 'index.html' : requestPath.slice(1);
      const target = path.resolve(base, relative);
      if (!target.startsWith(base + path.sep)) throw failure(404, 'Not found.');
      let bytes;
      try { bytes = await readFile(target); } catch { throw failure(404, 'Not found.'); }
      const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) { json(res, error.status ?? 400, { error: error.message }); }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mkdir('.data', { recursive: true });
  const port = Number(process.env.PORT ?? 4173);
  createServer({ database: '.data/venture.sqlite' }).listen(port, '127.0.0.1', () => console.log(`Venture Lab: http://localhost:${port}`));
}
