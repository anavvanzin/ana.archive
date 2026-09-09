// Re-exports from @shared
import { getDb, getAuthInstance } from '@shared';
import { GoogleAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { Auth } from 'firebase/auth';

export { getDb as getDatabase } from '@shared';

// Export the concrete Firestore and Auth instances so Firebase SDK functions
// like doc(db, ...), collection(db, ...), etc. pass internal type checks
export const db: Firestore = getDb();
export const auth: Auth = getAuthInstance();

export const googleProvider = new GoogleAuthProvider();

