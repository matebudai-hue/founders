import { createFirebaseStore } from './store-firebase.js';
import { createLocalStore } from './store-local.js';
import { startParticipant } from './participant.js';
import { startHome, startTrainer } from './trainer.js';
import { startProjector } from './projector.js';

const local = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('store') !== 'firebase';
const store = local ? createLocalStore() : createFirebaseStore();
const root = document.getElementById('app');
const q = new URLSearchParams(location.search);

function fail(e) {
  console.error(e);
  root.textContent = 'Nem sikerült csatlakozni a játékszerverhez. Ellenőrizd az internetkapcsolatot, és töltsd újra az oldalt.';
}

try {
  if (q.get('t')) startTrainer(store, root, q.get('t').toUpperCase()).catch(fail);
  else if (q.get('p')) { document.body.classList.add('projector'); startProjector(store, root, q.get('p').toUpperCase()).catch(fail); }
  else if (q.has('j')) startParticipant(store, root, q.get('j')).catch(fail);
  else if (q.has('tr')) startHome(store, root).catch(fail);
  else startParticipant(store, root, '').catch(fail);
} catch (e) { fail(e); }
