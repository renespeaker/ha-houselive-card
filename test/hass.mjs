// Nachgestelltes Home Assistant für die Browser-Tests. Läuft im Browser.
export function fakeHass({ states, entities = {}, devices = {}, areas = {}, logbook = [], history = {}, syslog = [], admin = true, modelUrl, dark = true }) {
  const calls = []; let push = null;
  const hass = {
    states, entities, devices, areas, themes: { darkMode: dark }, user: { is_admin: admin },
    callWS: async (m) => {
      calls.push(m.type);
      if (m.type === 'media_source/resolve_media') return { url: modelUrl, mime_type: 'image/svg+xml' };
      if (m.type === 'history/history_during_period') return Object.fromEntries(m.entity_ids.map((id) => [id, history[id] || []]));
      if (m.type === 'system_log/list') return syslog;
      throw new Error(`unbekannt: ${m.type}`);
    },
    connection: { subscribeMessage: async (cb, m) => { calls.push(m.type); push = cb; setTimeout(() => { cb({ events: logbook, start_time: 1, end_time: 2, partial: true }); cb({ events: [], start_time: 2, end_time: 3 }); }, 30); return () => calls.push('unsub'); } },
  };
  return { hass, calls, push: (e) => push({ events: [e] }) };
}
export const st = (state, attributes = {}, ago = 3600) => ({ state, attributes, last_changed: new Date(Date.now() - ago * 1000).toISOString(), last_updated: new Date(Date.now() - ago * 1000).toISOString() });
