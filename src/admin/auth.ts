import { getApp, getApps, initializeApp } from 'firebase/app';
import { browserSessionPersistence, getAuth, getIdTokenResult, GoogleAuthProvider, onIdTokenChanged, setPersistence, signInWithPopup, signOut, type User } from 'firebase/auth';
import { firebaseConfig } from '../config';
import { isOwner, OWNER_EMAIL } from '../pdf';

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

export class OwnerSession {
  owner: User | null = null;
  readonly ready: Promise<void>;
  private generation = 0;
  private listeners = new Set<(owner: User | null) => void>();
  constructor() {
    this.ready = new Promise(resolve => {
      onIdTokenChanged(auth, async user => {
        const generation = ++this.generation;
        if (!isOwner(user) || this.owner?.uid !== user?.uid) this.publish(null);
        let allowed = false;
        try { allowed = await this.allowed(user); } catch { /* Token failures deny access. */ }
        if (generation !== this.generation) return;
        this.publish(allowed && auth.currentUser?.uid === user?.uid ? user : null);
        resolve();
      }, () => { ++this.generation; this.publish(null); resolve(); });
    });
  }
  private async allowed(user: User | null): Promise<boolean> {
    if (!user || !isOwner(user)) return false;
    const { claims } = await getIdTokenResult(user);
    return claims.email === OWNER_EMAIL && claims.email_verified === true && claims.firebase?.sign_in_provider === 'google.com';
  }
  private publish(owner: User | null) {
    this.owner = owner;
    this.listeners.forEach(listener => listener(owner));
  }
  subscribe(listener: (owner: User | null) => void, signal: AbortSignal) {
    this.listeners.add(listener);
    signal.addEventListener('abort', () => this.listeners.delete(listener), { once: true });
  }
  async login(): Promise<void> {
    await setPersistence(auth, browserSessionPersistence);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account', login_hint: OWNER_EMAIL });
    const { user } = await signInWithPopup(auth, provider);
    try {
      if (!await this.allowed(user) || auth.currentUser?.uid !== user.uid) throw new Error('Only the verified owner Google account can edit these PDFs.');
      this.publish(user);
    } catch (error) { await this.logout(); throw error; }
  }
  async logout(): Promise<void> {
    ++this.generation;
    this.publish(null);
    await signOut(auth);
  }
  requireOwner(): User {
    if (!this.owner || auth.currentUser?.uid !== this.owner.uid) throw new Error('Sign in as the owner before publishing.');
    return this.owner;
  }
}
export const session = new OwnerSession();
