const { WebSocketServer } = require('ws');
const express = require('express');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// Store all connected WebSocket clients
const clients = new Set();

// ─── WebSocket Server (port 3000) ───────────────────────────────────────────
// React frontends connect here for real-time updates
const wss = new WebSocketServer({ port: 3000 });

wss.on('connection', (ws, req) => {
  const clientId = Date.now() + '-' + Math.random().toString(36).slice(2);
  ws.clientId = clientId;
  clients.add(ws);

  console.log(`[WS] Client connected: ${clientId} | Total: ${clients.size}`);

  // Send welcome + current client count
  ws.send(JSON.stringify({ event: 'connected', clientId, totalClients: clients.size }));

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`[WS] Client disconnected: ${clientId} | Total: ${clients.size}`);
  });

  ws.on('error', (err) => {
    console.error(`[WS] Error on client ${clientId}:`, err.message);
    clients.delete(ws);
  });
});

// ─── HTTP Server (port 3001) ─────────────────────────────────────────────────
// Laravel calls this endpoint to broadcast events to all WS clients

/**
 * POST /broadcast
 * Body: { event: string, data: any }
 * Called by Laravel after score submission or admin actions
 */
app.post('/broadcast', (req, res) => {
  const { event, data } = req.body;

  if (!event) {
    return res.status(400).json({ error: 'event is required' });
  }

  const message = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  let sent = 0;
  let failed = 0;

  clients.forEach((ws) => {
    if (ws.readyState === 1) { // OPEN
      ws.send(message);
      sent++;
    } else {
      clients.delete(ws); // cleanup dead clients
      failed++;
    }
  });

  console.log(`[BROADCAST] event="${event}" | sent=${sent} | failed/cleaned=${failed}`);
  res.json({ ok: true, sent, failed, totalClients: clients.size });
});

/**
 * GET /status
 * Health check endpoint
 */
app.get('/status', (req, res) => {
  res.json({
    status: 'running',
    wsPort: 3000,
    httpPort: 3001,
    connectedClients: clients.size,
    uptime: process.uptime(),
  });
});

app.listen(3001, () => {
  console.log('[HTTP] Broadcast server listening on http://localhost:3001');
});

console.log('[WS]   WebSocket server listening on ws://localhost:3000');