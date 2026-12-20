// Firestore-alapú tárolás (a Kreditjáték Firebase-projektjében, külön "founders" gyűjteményben).
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  initializeFirestore, doc, setDoc, updateDoc, onSnapshot, collection, deleteDoc, serverTimestamp,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyAh623-RLDVDkBWFQp6X-F1xBeNi8tLu2Y',
  authDomain: 'kreditjatek-a644e.firebaseapp.com',
  projectId: 'kreditjatek-a644e',
  storageBucket: 'kreditjatek-a644e.firebasestorage.app',
  messagingSenderId: '136070394488',
  appId: '1:136070394488:web:1d3f2187ac3acd0efab38d',
};

const ROOT = 'founders';

export function createFirebaseStore() {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const db = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    // iOS Safari és egyes céges hálózatok mellett stabilabb.
    experimentalAutoDetectLongPolling: true,
  });
  void ua;
  let uid = null;
  const gameRef = code => doc(db, ROOT, code);
  const playerRef = (code, pid) => doc(db, ROOT, code, 'players', pid);
  const viewRef = (code, pid) => doc(db, ROOT, code, 'views', pid);

  return {
    kind: 'firebase',
    async init() {
      await auth.authStateReady();
      const user = auth.currentUser || (await signInAnonymously(auth)).user;
      uid = user.uid;
      return uid;
    },
    get uid() { return uid; },
    async createGame(code, data) {
      await setDoc(gameRef(code), { ...data, trainerUid: uid, createdAt: Date.now() });
    },
    async saveGame(code, data) {
      await setDoc(gameRef(code), { ...data, trainerUid: uid });
    },
    watchGame(code, cb, onError) {
      return onSnapshot(gameRef(code), s => cb(s.exists() ? s.data() : null), onError);
    },
    async joinPlayer(code, pid, name) {
      await setDoc(playerRef(code, pid), {
        playerId: pid, authUid: uid, name, joinedAt: Date.now(), lastSeenAt: Date.now(), sub: {},
      });
    },
    async updatePlayer(code, pid, patch) {
      await updateDoc(playerRef(code, pid), { ...patch, lastSeenAt: Date.now() });
    },
    watchPlayers(code, cb, onError) {
      return onSnapshot(collection(db, ROOT, code, 'players'),
        s => cb(s.docs.map(d => d.data())), onError);
    },
    watchPlayer(code, pid, cb, onError) {
      return onSnapshot(playerRef(code, pid), s => cb(s.exists() ? s.data() : null), onError);
    },
    async deletePlayer(code, pid) {
      await deleteDoc(playerRef(code, pid));
      await deleteDoc(viewRef(code, pid)).catch(() => {});
    },
    async setView(code, pid, data) {
      await setDoc(viewRef(code, pid), data);
    },
    watchView(code, pid, cb, onError) {
      return onSnapshot(viewRef(code, pid), s => cb(s.exists() ? s.data() : null), onError);
    },
    serverTimestamp,
  };
}
