// Socket.IO wiring. The rules live in game.js.
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const game = require('./game');

const ROOM_TTL = 10 * 60 * 1000; // empty rooms are deleted after 10 minutes

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 3e6 });

const rooms = {};
const sids = new Map(); // `${code}:${pid}` -> socket id of that player's latest connection

function push(r) {
  r.players.forEach((p, id) => p.connected && io.to(sids.get(`${r.code}:${id}`)).emit('state', game.view(r, id)));
}

// Start or cancel the timer that deletes a room nobody is in.
function gc(r) {
  clearTimeout(r.gc);
  if (game.connected(r).length) return;
  r.gc = setTimeout(() => {
    delete rooms[r.code];
    for (const k of sids.keys()) if (k.startsWith(r.code + ':')) sids.delete(k);
  }, ROOM_TTL);
}

io.on('connection', (socket) => {
  const err = (message, extra) => socket.emit('err', { message, ...extra });

  // This socket stops being a player in its current room (if any).
  const detach = () => {
    const { code, pid } = socket.data;
    socket.data = {};
    const r = rooms[code];
    if (!r || sids.get(`${code}:${pid}`) !== socket.id) return;
    game.disconnect(r, pid);
    gc(r);
    push(r);
  };

  // enter: {code?, pid, name}; no code = create a room
  socket.on('enter', (d) => {
    try {
      const res = game.enter(rooms, d || {});
      if (res.error) return err(res.error, { gone: !!res.gone });
      const r = res.room, pid = String(d.pid).slice(0, 40);
      if (socket.data.code && (socket.data.code !== r.code || socket.data.pid !== pid)) detach();
      sids.set(`${r.code}:${pid}`, socket.id);
      socket.data = { code: r.code, pid };
      gc(r);
      push(r);
    } catch (e) { console.error(e); }
  });

  // every other event is a game action: settings, addItem, start, vote, leave, ...
  socket.onAny((ev, d) => {
    if (ev === 'enter') return;
    try {
      const { code, pid } = socket.data;
      const r = rooms[code];
      if (!r || !r.players.has(pid)) return;
      const e = game.act(r, pid, ev, d);
      if (e) err(e);
      if (ev === 'leave') { sids.delete(`${code}:${pid}`); socket.data = {}; gc(r); }
      push(r);
    } catch (e) { console.error(e); }
  });

  socket.on('disconnect', detach);
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Imposter is running on http://localhost:${port}`));
