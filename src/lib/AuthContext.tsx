import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { 
  getAuthInstance, 
  signInWithGoogle as sharedSignIn, 
  requestWorkspaceAccessToken,
  getCachedAccessToken,
  logout, 
  onAuthStateChanged, 
  getDb, 
  doc, 
  getDoc, 
  setDoc, 
  serverTimestamp 
} from '@shared';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isSigningIn: boolean;
  accessToken: string | null;
  hasWorkspaceAccess: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  requestWorkspaceAccess: () => Promise<string>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(getCachedAccessToken());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getAuthInstance(), async (currentUser) => {
      setUser(currentUser);
      setAccessToken(getCachedAccessToken());

      if (currentUser) {
        try {
          const db = getDb();
          const userRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userRef);

          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: currentUser.uid,
              email: currentUser.email || 'pesquisador@iurisvisio.app',
              displayName: currentUser.displayName || 'Pesquisador',
              role: 'user',
              xp: 0,
              level: 1,
              badges: [],
              createdAt: serverTimestamp(),
            });
          }
        } catch (dbErr) {
          console.warn('Could not sync user profile in Firestore:', dbErr);
        }
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signIn = async () => {
    setIsSigningIn(true);
    setError(null);
    try {
      const result = await sharedSignIn();
      setAccessToken(result.accessToken);
    } catch (err: any) {
      console.error('Error signing in:', err);
      if (err?.code === 'auth/popup-blocked') {
        setError('O navegador bloqueou a janela de autenticação. Por favor, permita popups neste site.');
      } else if (err?.code === 'auth/popup-closed-by-user') {
        setError('A janela de autenticação foi fechada antes de concluir o login.');
      } else {
        setError(err?.message || 'Falha ao autenticar com o Google. Tente novamente.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const requestWorkspaceAccess = async (): Promise<string> => {
    setIsSigningIn(true);
    setError(null);
    try {
      const token = await requestWorkspaceAccessToken();
      setAccessToken(token);
      return token;
    } catch (err: any) {
      console.error('Error requesting Google Workspace access:', err);
      if (err?.code === 'auth/popup-blocked') {
        setError('O navegador bloqueou a janela de permissões do Google Workspace.');
      } else if (err?.code === 'auth/popup-closed-by-user') {
        setError('A janela de autorização foi fechada antes da confirmação.');
      } else {
        setError(err?.message || 'Falha ao autorizar acesso ao Google Docs.');
      }
      throw err;
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOut = async () => {
    try {
      await logout();
      setAccessToken(null);
      setError(null);
    } catch (err: any) {
      console.error('Error signing out:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      isSigningIn, 
      accessToken, 
      hasWorkspaceAccess: Boolean(accessToken),
      error, 
      signIn, 
      requestWorkspaceAccess,
      signOut 
    }}>
      {children}
    </AuthContext.Provider>
  );
};
