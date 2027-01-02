// A pretend Google: sign-in, Drive and Sheets, close enough for the calls the app makes.
export function fakeGoogle() {
  const files = new Map(), sheets = new Map(), calendars = new Map();
  let n = 0;
  const g = {
    files, sheets, calendars, calendarOn: true, fail: 0, signins: 0, deny: false,
    handler(req, res) {
      const url = new URL(req.url, 'http://x');
      if (!url.pathname.startsWith('/fake/')) return false;
      const chunks = [];
      req.on('data', (c) => chunks.push(c)).on('end', () => {
        try { answer(req, res, url, Buffer.concat(chunks)); } catch (e) { console.log('FAIL fake Google', e); res.writeHead(500).end('{}'); }
      });
      return true;
    },
    // Signing in happens on another site, as it does for real. That also keeps the app's offline worker out of it.
    use: (origin) => `Object.assign(Core.api,{auth:'${origin.replace('localhost','127.0.0.1')}/fake/auth',drive:'${origin}/fake/drive',upload:'${origin}/fake/upload',sheets:'${origin}/fake/sheets',calendar:'${origin}/fake/calendar'})`,
  };
  const meta = (id) => ({ id, ...files.get(id), data: undefined });
  const put = (id, more) => { files.set(id, { name: '', createdTime: String(++n).padStart(5, '0'), appProperties: {}, ...files.get(id), ...more, md5Checksum: 'm' + ++n }); return meta(id); };
  function answer(req, res, url, body) {
    const path = url.pathname.slice(6), q = url.searchParams, json = (x, s = 200) => res.writeHead(s, { 'Content-Type': 'application/json' }).end(JSON.stringify(x)), read = () => JSON.parse(body.toString());
    if (path === 'auth') {
      g.signins++;
      const back = new URLSearchParams(g.deny ? { error: 'access_denied', state: q.get('state') } : { access_token: 'tok', expires_in: '3600', scope: q.get('scope'), state: q.get('state') });
      return res.writeHead(302, { Location: `${q.get('redirect_uri')}#${back}` }).end();
    }
    if (g.fail) return json({ error: { message: 'pretend problem' } }, g.fail);
    if (req.headers.authorization !== 'Bearer tok') return json({}, 401);
    if (path.startsWith('calendar')) {
      if (!g.calendarOn) return json({ error: { message: 'Google Calendar API has not been used in project 1 before or it is disabled.' } }, 403);
      const [, cid, eid] = /^calendar\/calendars\/?([^/]*)(?:\/events\/?(.*))?$/.exec(path), list = calendars.get(cid);
      if (!cid) { const made = 'cal' + ++n; calendars.set(made, new Map()); g.removed = new Set(); return json({ id: made }); }
      if (!list) return json({ error: { message: 'Not Found' } }, 404);
      if (req.method === 'GET') return json({ items: [...list.values()] });
      g.calendarWrites = (g.calendarWrites ?? 0) + 1;
      if (req.method === 'DELETE') { eid ? (list.delete(eid), g.removed.add(cid + eid)) : calendars.delete(cid); return res.writeHead(204).end(); }
      const key = eid || read().id || 'event' + ++n;
      if (!/^[a-v0-9]{5,1024}$/.test(key)) return json({ error: { message: 'Invalid resource id value.' } }, 400);
      // The real one remembers the ids of removed events too.
      if (!eid && (list.has(key) || g.removed.has(cid + key))) return json({ error: { message: 'The requested identifier already exists.' } }, 409);
      list.set(key, { ...read(), id: key });
      return json(list.get(key));
    }
    const id = path.split('/files/')[1];
    if (path.startsWith('upload')) {
      if (req.method === 'PATCH') return json(put(id, { data: body }));
      const [, head, data] = body.toString('latin1').split('--ledgerlab-part'), after = (s) => s.slice(s.indexOf('\r\n\r\n') + 4, -2);
      return json(put('file' + ++n, { ...JSON.parse(Buffer.from(after(head), 'latin1').toString()), data: Buffer.from(after(data), 'latin1') }));
    }
    if (path.startsWith('drive')) {
      if (req.method === 'POST') return json(put('file' + ++n, read()));
      if (req.method === 'DELETE') return files.delete(id) ? res.writeHead(204).end() : json({ error: { message: 'File not found.' } }, 404);
      if (req.method === 'PATCH') return json(put(id, read()));
      if (id) return res.writeHead(200).end(files.get(id).data);
      return json({ files: [...files.keys()].map(meta).filter((f) => f.appProperties.app === 'ledgerlab') });
    }
    if (path === 'sheets') {
      const s = read(), sid = 'sheet' + ++n;
      sheets.set(sid, Object.fromEntries(s.sheets.map((t) => [t.properties.title, { size: t.properties.gridProperties.rowCount, rows: [] }])));
      put(sid, { name: s.properties.title });
      return json({ spreadsheetId: sid });
    }
    const [, sid, , what] = /^sheets\/(\w+)(\/values)?[/:]?(.*)$/.exec(path), tabs = sheets.get(sid), name = (r) => r.replace(/^'|'(!.*)?$/g, '');
    if (!tabs) return json({ error: { message: 'Requested entity was not found.' } }, 404);
    if (what === 'batchClear') { read().ranges.forEach((r) => (tabs[name(r)].rows = [])); return json({}); }
    if (what === 'batchUpdate' && path.includes('/values')) {
      const b = read();
      if (b.valueInputOption !== 'RAW') throw Error('text must be written as text');
      for (const d of b.data) { const t = tabs[name(d.range)]; if (d.values.length > t.size) throw Error('more rows than the tab has'); t.rows = structuredClone(d.values); }
      return json({});
    }
    if (what === 'batchUpdate') return json({});
    // Like the real one, empty cells at the end of a row are left out.
    if (what === 'batchGet') return json({ valueRanges: q.getAll('ranges').map((r) => ({ values: tabs[name(r)].rows.map((row) => { const c = [...row]; while (c.length && c.at(-1) === '') c.pop(); return c; }) })) });
    const tab = tabs[name(decodeURIComponent(what).replace(/:clear$/, ''))];
    if (!tab) return json({ error: { message: 'Unable to parse range' } }, 400);
    if (what.endsWith(':clear')) { tab.rows = []; return json({}); }
    if (req.method === 'PUT') { tab.rows = read().values.map(([t], i) => [t, !i ? 'Price' : t === 'NSE:INFY' ? 1700.5 : t === 'VOO' ? 'Loading...' : '#N/A']); return json({}); }
    throw Error('unknown call ' + req.method + ' ' + path);
  }
  return g;
}
