import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { phraseId, type Phrase } from '../core/phrases';
import { getFirebaseApp } from '../firebase';

/**
 * Opt-in sync of the "About me" profile and saved phrases through Firestore, under an anonymous
 * account. Paths and fields match firestore.rules. Conversation text is never written.
 */

let db: Firestore | null = null;

function firestore(): Firestore {
  // Offline cache: reads and writes keep working without a network and catch up later.
  db ??= initializeFirestore(getFirebaseApp(), { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  return db;
}

/** Resolves with the signed-in user, signing in anonymously if nobody is. */
export function ensureSignedIn(): Promise<User> {
  const auth = getAuth(getFirebaseApp());
  return new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(
      auth,
      (user) => {
        if (user) {
          stop();
          resolve(user);
        } else {
          signInAnonymously(auth).catch((err: unknown) => {
            stop();
            reject(err);
          });
        }
      },
      reject,
    );
  });
}

const phrasesRef = (uid: string) => collection(firestore(), 'users', uid, 'phrases');
const phraseRef = (uid: string, text: string) => doc(firestore(), 'users', uid, 'phrases', phraseId(text));

const toDoc = (p: Phrase) => ({ text: p.text.slice(0, 300), uses: Math.trunc(p.uses), lastUsed: Math.trunc(p.lastUsed) });

export async function fetchPhrases(uid: string): Promise<Phrase[]> {
  const snap = await getDocs(phrasesRef(uid));
  return snap.docs.map((d) => d.data() as Phrase);
}

/** Live phrase list, including this device's writes before the server confirms them. */
export function watchPhrases(uid: string, onChange: (phrases: Phrase[]) => void, onError: (err: Error) => void): () => void {
  return onSnapshot(phrasesRef(uid), (snap) => onChange(snap.docs.map((d) => d.data() as Phrase)), onError);
}

export function savePhrase(uid: string, phrase: Phrase): Promise<void> {
  return setDoc(phraseRef(uid, phrase.text), toDoc(phrase));
}

/** Writes many phrases at once (Firestore batches hold up to 500 writes). */
export async function savePhrases(uid: string, phrases: Phrase[]): Promise<void> {
  for (let i = 0; i < phrases.length; i += 400) {
    const batch = writeBatch(firestore());
    for (const p of phrases.slice(i, i + 400)) batch.set(phraseRef(uid, p.text), toDoc(p));
    await batch.commit();
  }
}

export function deletePhrase(uid: string, text: string): Promise<void> {
  return deleteDoc(phraseRef(uid, text));
}

export async function fetchProfile(uid: string): Promise<string | null> {
  const snap = await getDoc(doc(firestore(), 'users', uid));
  const profile = snap.exists() ? (snap.data() as { profile?: unknown }).profile : undefined;
  return typeof profile === 'string' ? profile : null;
}

export function saveProfile(uid: string, profile: string): Promise<void> {
  return setDoc(doc(firestore(), 'users', uid), { profile: profile.slice(0, 2000), updatedAt: serverTimestamp() });
}
