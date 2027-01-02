// Opening with a fingerprint, face or PIN, using Chrome's pretend fingerprint reader.
import { open } from './browser.mjs';
import { steps } from './steps.mjs';
const p = await open({ size: [390, 844] });
const { js, check, until, shot } = p, s = steps(p), { tap, has, send, text } = s;
const PASS = 'green tea at noon';
await p.send('WebAuthn.enable');
let reader;
const plug = async (hasPrf, isUserVerified = true) => {
  if (reader) await p.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: reader });
  const options = { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf, isUserVerified, automaticPresenceSimulation: true };
  reader = (await p.send('WebAuthn.addVirtualAuthenticator', { options })).result.authenticatorId;
};
const finger = (ok) => p.send('WebAuthn.setUserVerified', { authenticatorId: reader, isUserVerified: ok });
const passkeys = async () => (await p.send('WebAuthn.getCredentials', { authenticatorId: reader })).result.credentials;
const opened = `!document.body.dataset.locked`, locked = `document.querySelector('#gate h1')`;
const settle = `!document.querySelector('#dlg').open||!document.querySelector('#ae').hidden`;
const turnOn = async (pass = PASS) => { await js(`go('settings')`); await until(`document.querySelector('[data-pkon]')`); await tap('[data-pkon]'); await send('#pkf', { p: pass }); await until(settle); };
const lockNow = async () => { await js(`globalThis.old=1;go('settings')`); await tap('[data-locknow]'); await until(`typeof old==='undefined'&&${locked}`); };

// a device with no reader
await s.create('Priya', 'Dev');
await js(`go('settings')`);
await until(`pkCan!==null`);
check('without a screen lock it explains what to do', (await has('#pkbox', 'Windows Hello')) && !(await js(`!!document.querySelector('[data-pkon]')`)), await text('#pkbox'));

// a reader that can't give a secret
await plug(false);
await p.load(); check('no passkey: asks for the passphrase as before', await js(`!!document.querySelector('#gopen')&&!document.querySelector('[data-g=unlock]')`));
await s.unlock(); await s.add('bank', { n: 'Savings account', bal: '50000' });
await turnOn();
check('a device that can’t do it safely is refused', await has('#ae', 'can’t do this safely'), await text('#ae'));
check('and nothing was kept', await js(`Core.load('pk').then(x=>x===undefined&&!S.pk)`));
check('the unused passkey is cleaned up', (await passkeys()).length === 0);
await tap('[data-close]');

// turning it on
await plug(true);
await turnOn('not my passphrase');
check('needs the right passphrase', (await has('#ae', 'isn’t right')) && (await passkeys()).length === 0);
await finger(false); await send('#pkf', { p: PASS }); await until(`!document.querySelector('#ae').hidden&&!document.querySelector('#pkf .pri').disabled`);
check('a refused fingerprint changes nothing', (await has('#ae', 'nothing has changed')) && (await js('!S.pk')), await text('#ae'));
await shot('pk-dialog');
await plug(true); await tap('[data-close]'); // the pretend reader stops working after refusals, so use a new one
await js(`document.querySelector('[data-set=stay]').click()`); await p.sleep(200);
check('was staying unlocked', await js(`Core.load('key').then(k=>!!k)`));
await turnOn();
check('turned on', await has('#pkbox', 'is on', 'Turn it off'), (await text('#pkbox')) + ' | ' + (await text('#ae')));
check('staying unlocked is off now', await js(`Core.load('key').then(k=>k===undefined&&!S.stay)`));
await p.sleep(200); await js(`document.querySelector('#pkbox').scrollIntoView({block:'center'})`); await shot('pk-settings');
const [one] = await passkeys();
check('one passkey, for this site only', (await passkeys()).length === 1 && one.rpId === 'localhost', JSON.stringify(one));
check('the passkey says nothing about the person', !/Priya|Dev\b/.test(JSON.stringify([one.userName, one.userDisplayName])));
const kept = await js(`Core.load('pk').then(k=>Object.keys(k).sort().join())`);
check('only the locked key is stored', kept === 'cid,cred,id,iv,key,salt', kept);
check('it isn’t part of what syncs', await js(`!('pk' in meta())&&!JSON.stringify([S.header,S.doc]).includes(S.pk.cid)`));

// opening with it
await p.load(); await until(opened, 'opening by itself');
check('opens by itself when the app starts', (await js(`Object.values(A).map(a=>a.nm+a.b).join()`)) === 'Savings account50000');
check('the key can’t be copied out', await js('!S.key.extractable'));
await s.entry('250 uber savings account');
await lockNow(); await p.sleep(500);
check('doesn’t ask straight after locking', (await js('!S.open&&!S.key')) && (await js(`!document.querySelector('[data-pkopen]').disabled`)));
await shot('pk-unlock');
await tap('[data-pkopen]'); await until(opened); check('opens with one tap', (await js('T.length')) === 1);

// the wrong finger
await finger(false); await p.load(); await p.sleep(600);
check('wrong finger: stays locked', await js('!S.open&&!S.key&&!S.doc&&!T.length'));
await until(`!document.querySelector('[data-pkopen]').disabled`); await tap('[data-pkopen]'); await until(`!document.querySelector('#ge').hidden`);
check('and says what to do', await has('#ge', 'Try again, or use your passphrase'));
await tap('[data-g=bypass]'); await shot('pk-passphrase');
await s.unlock('not my passphrase'); check('wrong passphrase still refused', await has('#ge', 'isn’t right'));
await tap('[data-g=unlock]'); check('can go back to the fingerprint', await js(`!!document.querySelector('[data-pkopen]')`));
await tap('[data-g=bypass]'); await s.unlock(); check('the passphrase always works', (await js('T.length')) === 1);
await plug(true); await js(`go('settings')`); await tap('[data-pkoff]'); await until(`document.querySelector('[data-pkon]')`); await turnOn();

// choosing the passphrase while the device is still waiting
await p.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId: reader, enabled: false });
await p.load(); await until(`document.querySelector('[data-pkopen]')?.disabled`); await tap('[data-g=bypass]'); await s.unlock();
await p.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId: reader, enabled: true }); await p.sleep(300);
check('no clash with a waiting prompt', (await js(`S.open&&T.length===1&&!document.body.dataset.locked`)));

// a changed passphrase, and the recovery key
await js(`go('settings')`); await tap('[data-chpass]'); await send('#cpf', { p0: PASS, p1: 'blue sky morning', p2: 'blue sky morning' }); await until(`!document.querySelector('#dlg').open`);
await p.load(); await until(opened); check('still opens after a new passphrase', (await js('T.length')) === 1);
await lockNow(); await tap('[data-g=bypass]'); await tap('[data-g=forgot]'); check('the recovery key is still offered', await js(`!!document.querySelector('#grec')`)); await tap('[data-g=back]');

// a passkey that gives a different secret
await js(`Core.load('pk').then(k=>{globalThis.good=k;S.pk={...k,salt:crypto.getRandomValues(new Uint8Array(32))};return 1})`);
await tap('[data-pkopen]'); await until(`!document.querySelector('#ge').hidden`);
check('a wrong secret doesn’t open it', (await has('#ge', 'can’t open your ledger any more')) && (await js('!S.open')));
await js('S.pk=good;1');

// a passkey deleted in the device's settings
await p.send('WebAuthn.clearCredentials', { authenticatorId: reader }); await p.load();
await tap('[data-g=bypass]'); await s.unlock('blue sky morning'); check('a deleted passkey doesn’t lock anyone out', (await js('T.length')) === 1);
await js(`go('settings')`); await tap('[data-pkoff]'); await until(`document.querySelector('[data-pkon]')`); await turnOn('blue sky morning');
check('can be set up again', (await passkeys()).length === 1);

// another ledger on this device
await js(`(async()=>{const v=await Core.createVault('another ledger pass');await takeOver(v.header,v.key,Core.emptyDoc())})()`);
check('a different ledger doesn’t keep the old passkey', await js(`Core.load('pk').then(x=>x===undefined&&!S.pk)`));
check('and it is removed from the device', (await passkeys()).length === 0);

// turning it off
await js(`(async()=>{const v=await Core.createVault('${PASS}'),d=Core.emptyDoc();Core.update(d,new Map([['person/p1',{n:'Priya',tax:20,sq:1}]]),'x',Date.now());await takeOver(v.header,v.key,d);await openLedger()})()`);
await turnOn(); await js(`go('settings')`); await tap('[data-pkoff]'); await until(`document.querySelector('[data-pkon]')`);
check('turning it off removes it', (await js(`Core.load('pk').then(x=>x===undefined)`)) && (await passkeys()).length === 0);
await p.load(); check('then the passphrase is asked for', await js(`!!document.querySelector('#gopen')`)); await s.unlock();
check('and opens it', await js('S.open'));
for (const w of [390, 820, 1360]) { await p.resize(w); await js(`go('settings')`); check(`settings fit at ${w}`, (await js('document.documentElement.scrollWidth-innerWidth')) <= 0); }
p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/Failed to load resource|WrongKey/.test(e)));
await p.finish('passkey');
