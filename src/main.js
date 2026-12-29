import { createFirebaseStore } from './store-firebase.js';
import { createLocalStore } from './store-local.js';
import { createDemoStore } from './store-demo.js';
import { startParticipant } from './participant.js';
import { startHome, startTrainer } from './trainer.js';
import { startProjector } from './projector.js';

const q = new URLSearchParams(location.search);
const local = ['localhost', '127.0.0.1'].includes(location.hostname) && q.get('store') !== 'firebase';
const store = q.has('demo') ? createDemoStore() : local ? createLocalStore() : createFirebaseStore();
const root = document.getElementById('app');

function fail(e) {
  console.error(e);
  root.textContent = 'Nem sikerült csatlakozni a játékszerverhez. Ellenőrizd az internetkapcsolatot, és töltsd újra az oldalt.';
}

try {
  if (q.get('t')) { document.body.classList.add('trainer'); startTrainer(store, root, q.get('t').toUpperCase()).catch(fail); }
  else if (q.get('p')) { document.body.classList.add('projector'); startProjector(store, root, q.get('p').toUpperCase()).catch(fail); }
  else if (q.has('j')) startParticipant(store, root, q.get('j')).catch(fail);
  else if (q.has('tr') || q.has('demo')) { document.body.classList.add('trainer'); startHome(store, root).catch(fail); }
  else startParticipant(store, root, '').catch(fail);
} catch (e) { fail(e); }
