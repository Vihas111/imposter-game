import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { newId } from './lib.js';

const pid = localStorage.pid || (localStorage.pid = newId());
const urlRoom = (new URLSearchParams(location.search).get('room') || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

/**
 * One Socket.IO connection. The server pushes this player's whole view of the room after
 * every change; we keep the latest copy in S. The room code lives in localStorage so a
 * refresh (or a dropped connection) puts you back in your seat.
 */
export function useGame() {
  const [S, setS] = useState(null);
  const [online, setOnline] = useState(false);
  const [rejoining, setRejoining] = useState(!!localStorage.code);
  const [toasts, setToasts] = useState([]);
  const sock = useRef(null);
  const rejoin = useRef(false);
  const inRoom = useRef(false);

  const toast = useCallback((msg, kind = 'error') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  useEffect(() => {
    const s = io();
    sock.current = s;
    s.on('connect', () => {
      setOnline(true);
      const code = localStorage.code;
      if (code) { rejoin.current = true; setRejoining(true); s.emit('enter', { pid, code }); }
    });
    s.on('disconnect', () => setOnline(false));
    s.on('state', (st) => {
      rejoin.current = false;
      setRejoining(false);
      localStorage.code = st.code;
      if (location.search) history.replaceState(null, '', location.pathname);
      inRoom.current = true;
      setS(st);
    });
    s.on('err', (e) => {
      const message = typeof e === 'string' ? e : e.message;
      if (rejoin.current) {
        // our saved room is gone (server restarted, or it closed): back to the start screen
        rejoin.current = false;
        setRejoining(false);
        delete localStorage.code;
        if (inRoom.current) toast(e.gone ? 'That room has closed' : message);
        inRoom.current = false;
        setS(null);
        return;
      }
      toast(message);
    });
    return () => { s.removeAllListeners(); s.close(); };
  }, [toast]);

  const send = useCallback((ev, d) => {
    const s = sock.current;
    if (!s || !s.connected) { toast('Still connecting. Try again in a moment.'); return false; }
    s.emit(ev, d);
    return true;
  }, [toast]);

  const enter = useCallback((name, code) => {
    localStorage.name = name.trim();
    return send('enter', { pid, name, code });
  }, [send]);

  const leave = useCallback(() => {
    send('leave');
    delete localStorage.code;
    inRoom.current = false;
    setS(null);
  }, [send]);

  const view = useMemo(() => {
    if (!S) return null;
    const byId = new Map(S.players.map((p) => [p.id, p]));
    return {
      me: byId.get(pid),
      isHost: S.host === pid,
      nameOf: (id) => (byId.get(id) || { name: '?' }).name,
      online: S.players.filter((p) => p.connected),
    };
  }, [S]);

  return { S, view, pid, urlRoom, online, rejoining: rejoining && !S, toasts, toast, send, enter, leave };
}
