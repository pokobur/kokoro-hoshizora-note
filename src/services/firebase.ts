import { FirebaseError, getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import { initializeFirestore, memoryLocalCache } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyDFu3kmZaAxgdnzx6STSNeu1aqtNX6EEDk',
  authDomain: 'kokoro-hoshizora-note.firebaseapp.com',
  projectId: 'kokoro-hoshizora-note',
  storageBucket: 'kokoro-hoshizora-note.firebasestorage.app',
  messagingSenderId: '217473951504',
  appId: '1:217473951504:web:9ad7f295e76758d739e795',
};

const primaryApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Session-only auth (not persisted to localStorage / IndexedDB)
export const auth = (() => {
  try {
    return initializeAuth(primaryApp, {
      persistence: browserSessionPersistence,
    });
  } catch {
    return getAuth(primaryApp);
  }
})();

// Strictly memory-only cache so no facility/child records remain on device offline storage
export const db = initializeFirestore(primaryApp, {
  localCache: memoryLocalCache(),
});

/**
 * Create a new Firebase Auth account without disturbing the admin's active primary Auth session.
 */
export async function createStaffAuthAccount(
  email: string,
  password: string
): Promise<string> {
  const secondaryName = 'staff-creator';
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = (() => {
    try {
      return initializeAuth(secondaryApp, {
        persistence: inMemoryPersistence,
      });
    } catch {
      return getAuth(secondaryApp);
    }
  })();

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      email.trim(),
      password
    );
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } catch (err) {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup sign-out error
    }
    throw err;
  }
}

export async function sendStaffPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export function formatFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-email':
        return 'メールアドレスの形式が正しくありません。';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'メールアドレスまたはパスワードが一致しませんでした。';
      case 'auth/email-already-in-use':
        return 'このメールアドレスはすでに登録されています。';
      case 'auth/weak-password':
        return 'パスワードは6文字以上で入力してください。';
      case 'auth/too-many-requests':
        return 'ログイン試行回数が上限に達しました。しばらく待ってから再度お試しください。';
      case 'auth/operation-not-allowed':
        return 'Firebase Authentication でメール/パスワードまたは匿名認証が有効化されていません。';
      case 'auth/network-request-failed':
        return 'ネットワークエラーが発生しました。通信状況をご確認ください。';
      case 'permission-denied':
        return '権限がありません。施設アカウントやセキュリティルールをご確認ください。';
      default:
        return `認証・通信エラー（${error.code}）`;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return '処理中にエラーが発生しました。';
}
