import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const FIREBASE_CONFIGURED = true;

export const SCHOOL_DOMAIN = 'patelhs.org';

export const TEACHER_EMAILS = [
  'rwvradenbu16@gmail.com',
  'richard.vradenburgh@patelhs.org',
];

export const firebaseConfig = {
  apiKey: 'AIzaSyCohyU_dxlpcyFK2_QTIrQwwrZ8KXKg7MI',
  authDomain: 'mr-v-math.firebaseapp.com',
  projectId: 'mr-v-math',
  storageBucket: 'mr-v-math.firebasestorage.app',
  messagingSenderId: '1082962854020',
  appId: '1:1082962854020:web:01d28e855fe4ebfeccc2d1',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
// Allow account selection without hd lock so both @patelhs.org and teacher Gmail work
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export function isTeacherEmail(email) {
  return TEACHER_EMAILS.includes(String(email || '').trim().toLowerCase());
}
