'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { RoomStore } = require('./store');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) {
        const err = new Error('Payload too large');
        err.status = 413;
        reject(err);
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON body');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function createAppServer(options = {}) {
  const dataFile =
    options.dataFile ||
    process.env.DATA_FILE ||
    path.join(__dirname, '..', 'data', 'rooms.json');
  const publicDir =
    options.publicDir || path.join(__dirname, '..', 'public');
  const store = new RoomStore(dataFile);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;
      const method = req.method.toUpperCase();

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/rooms' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = store.createRoom(body);
        return sendJson(res, 201, result);
      }

      const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)(?:\/(.*))?$/);
      if (roomMatch) {
        const code = roomMatch[1];
        const sub = roomMatch[2] || '';
        const playerToken = req.headers['x-player-token'];
        const hostToken = req.headers['x-host-token'];

        if (sub === '' && method === 'GET') {
          return sendJson(res, 200, { room: store.getPublicRoomState(code) });
        }

        if (sub === 'host-login' && method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(res, 200, store.hostLogin(code, body.pin));
        }

        if (sub === 'join' && method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(res, 201, store.joinPlayer(code, body));
        }

        if (sub === 'login' && method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(res, 200, store.loginPlayer(code, body));
        }

        if (sub === 'me' && method === 'GET') {
          return sendJson(res, 200, { me: store.getMe(code, playerToken) });
        }

        if (sub === 'mission' && method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(res, 200, store.submitMission(code, playerToken, body));
        }

        if (sub === 'select-action' && method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(res, 200, store.selectAction(code, playerToken, body.actionIndex));
        }

        if (sub === 'complete' && method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(
            res,
            200,
            store.toggleComplete(code, playerToken, body.completed, body.actionIndex)
          );
        }

        if (sub === 'distribute' && method === 'POST') {
          return sendJson(res, 200, store.distributeRoom(code, hostToken));
        }

        if (sub === 'end-reveal' && method === 'POST') {
          return sendJson(res, 200, store.endTripReveal(code, hostToken));
        }

        if (sub === 'new-round' && method === 'POST') {
          return sendJson(res, 200, store.startNewRound(code, hostToken));
        }

        const removeMatch = sub.match(/^players\/([^/]+)$/);
        if (removeMatch && method === 'DELETE') {
          return sendJson(res, 200, store.removePlayer(code, hostToken, removeMatch[1]));
        }

        return sendJson(res, 404, { error: 'API route not found' });
      }

      if (method === 'GET' || method === 'HEAD') {
        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const resolved = path.resolve(publicDir, relPath);
        if (!resolved.startsWith(path.resolve(publicDir))) {
          res.writeHead(403);
          return res.end('Forbidden');
        }

        let filePath = resolved;
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(publicDir, 'index.html');
        }

        const ext = path.extname(filePath);
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const content = fs.readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': contentType });
        return res.end(method === 'HEAD' ? undefined : content);
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) {
        console.error(err);
      }
      return sendJson(res, status, {
        error: err.message || 'Internal server error'
      });
    }
  });

  server.store = store;
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const server = createAppServer();
  server.listen(port, host, () => {
    console.log(`Secret Trip Mission server running at http://localhost:${port}`);
  });
}

module.exports = { createAppServer };
