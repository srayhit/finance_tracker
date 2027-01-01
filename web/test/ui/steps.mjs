// Steps the newer suites share: filling in forms the way a person would.
export function steps(p) {
  const q = JSON.stringify;
  const s = {
    tap: (sel) => p.js(`document.querySelector(${q(sel)}).click()`),
    text: (sel = '#main') => p.js(`document.querySelector(${q(sel)})?.textContent??''`),
    has: async (sel, ...w) => { const t = await s.text(sel); return w.every((x) => t.includes(x)); },
    fill: (form, o) => p.js(`(()=>{const f=document.querySelector(${q(form)});for(const[k,v]of Object.entries(${q(o)})){const e=f.elements[k];if(e.type==='checkbox')e.checked=v;else e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}})()`),
    send: (form, o = {}) => s.fill(form, o).then(() => p.js(`document.querySelector(${q(form)}).requestSubmit()`)),
    create: async (me = 'Priya', other = '', pass = 'green tea at noon') => {
      await s.tap('[data-g=create]');
      await s.send('#gnew', { me, other, p1: pass, p2: pass });
      await p.until(`document.querySelector('#rk')`);
      const key = await s.text('#rk');
      await p.js(`document.querySelector('#rkok').click()`);
      await s.tap('#rkgo');
      await p.until(`!document.body.dataset.locked`);
      return key;
    },
    unlock: async (pass = 'green tea at noon') => { await s.send('#gopen', { p: pass }); await p.until(`!document.body.dataset.locked||!document.querySelector('#ge').hidden`); },
    add: async (kind, o) => { await p.js(`openNew(${q(kind)})`); await s.fill('#af', o); await s.tap('#af .pri'); await s.saved(); },
    entry: async (line) => { await p.js(`go('add');document.querySelector('#qi').value=${q(line)};document.querySelector('#qf').requestSubmit();document.querySelector('#dlg .pri').click()`); await s.saved(); },
    saved: async () => { await p.sleep(60); await p.js('S.saving.then(()=>1)'); await p.sleep(20); await p.js('S.saving.then(()=>1)'); },
    stored: () => p.js(`(async()=>{const o=[];for(const k of['header','data','meta','key']){const v=await Core.load(k);o.push(v instanceof Uint8Array?new TextDecoder('latin1').decode(v):v instanceof CryptoKey?'key '+v.extractable:JSON.stringify(v))}return o.join('\\n')+JSON.stringify({...localStorage})})()`),
  };
  return s;
}
