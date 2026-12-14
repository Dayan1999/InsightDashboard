'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '@/lib/firebase/config';
import type { ApprovalStatus, HotelUser, UserRole } from '@/types/hotel';

export interface RolePermissions {
  canViewSummaryTotals: (approvalStatus?: ApprovalStatus) => boolean;
  canApproveDay: boolean;
  canMutateOperations: boolean;
  canCancelFunctions: boolean;
  canDeleteFinancialOrOps: boolean;
  canAccessSystemSettings: boolean;
  isReadOnlyAudit: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  return {
    canViewSummaryTotals: (approvalStatus?: ApprovalStatus) => {
      if (role === 'hotel_manager' || role === 'system_admin') return true;
      if (role === 'head_office') return approvalStatus === 'approved';
      return false; // front_office cannot see approved sales totals
    },
    canApproveDay: role === 'hotel_manager' || role === 'system_admin',
    canMutateOperations: role !== 'head_office',
    canCancelFunctions: role === 'hotel_manager' || role === 'system_admin',
    canDeleteFinancialOrOps: role === 'hotel_manager' || role === 'system_admin',
    canAccessSystemSettings: role === 'system_admin',
    isReadOnlyAudit: role === 'head_office',
  };
}

interface AuthContextValue {
  user: HotelUser | null;
  loading: boolean;
  permissions: RolePermissions;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<HotelUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setUser(null);
      setLoading(false);
      return;
    }

    const firestore = db;
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      const userRef = doc(firestore, 'users', fbUser.uid);
      const existingSnap = await getDoc(userRef);
      if (!existingSnap.exists()) {
        await setDoc(userRef, {
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Staff Member',
          email: fbUser.email || '',
          role: 'front_office',
        });
      }

      unsubProfile = onSnapshot(userRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<HotelUser>;
          setUser({
            uid: snap.id,
            name: data.name || fbUser.displayName || fbUser.email || 'Staff Member',
            email: data.email || fbUser.email || '',
            role: data.role || 'front_office',
          });
        }
        setLoading(false);
      });
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error(
        'Firebase Auth is not configured. Add NEXT_PUBLIC_FIREBASE_* values in .env.local.'
      );
    }
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    if (!isFirebaseConfigured || !auth || !db) {
      throw new Error(
        'Firebase Auth is not configured. Add NEXT_PUBLIC_FIREBASE_* values in .env.local.'
      );
    }
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    await setDoc(doc(db, 'users', cred.user.uid), {
      name: name.trim(),
      email: email.trim(),
      role: 'front_office',
    });
  };

  const signOut = async () => {
    if (auth) {
      await firebaseSignOut(auth);
    }
    setUser(null);
  };

  const permissions = getRolePermissions(user?.role ?? 'front_office');

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        permissions,
        signInWithEmail,
        registerWithEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
