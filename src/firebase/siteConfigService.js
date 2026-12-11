import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebaseConfig.js';

const SITE_ACCESS_DOC = doc(db, 'siteConfig', 'access');

export function subscribeSiteAccess(onChange, onError) {
  return onSnapshot(
    SITE_ACCESS_DOC,
    (snap) => {
      const publicAccess = Boolean(snap.exists() && snap.data()?.publicAccess);
      onChange(publicAccess);
    },
    (err) => {
      onChange(false);
      onError?.(err);
    }
  );
}

export async function setSitePublicAccess(publicAccess, updatedByEmail = '') {
  await setDoc(
    SITE_ACCESS_DOC,
    {
      publicAccess: Boolean(publicAccess),
      updatedBy: String(updatedByEmail || '').trim().toLowerCase(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
