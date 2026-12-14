'use client';

import React, { useState } from 'react';
import { AlertTriangle, Building2, Lock } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { isFirebaseConfigured } from '@/lib/firebase/config';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginScreen() {
  const { signInWithEmail, registerWithEmail } = useAuth();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(name, email, password);
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : 'Authentication failed.';
      if (
        rawMessage.includes('auth/invalid-credential') ||
        rawMessage.includes('auth/user-not-found') ||
        rawMessage.includes('auth/wrong-password')
      ) {
        setError(
          'Invalid email or password. If you do not have an account yet, switch to "Create Staff Account" below to register.'
        );
      } else if (rawMessage.includes('auth/email-already-in-use')) {
        setError(
          'An account with this email address already exists. Please switch to "Sign In".'
        );
      } else if (rawMessage.includes('auth/weak-password')) {
        setError('Password should be at least 6 characters long.');
      } else if (rawMessage.includes('auth/too-many-requests')) {
        setError('Access temporarily disabled due to many failed attempts. Try again later.');
      } else {
        setError(rawMessage);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white shadow">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            JADE GREEN INSIGHTS
          </h1>
          <p className="text-sm text-slate-500">
            Hotel Operations - Real Time Ledger
          </p>
        </div>

        {!isFirebaseConfigured && (
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>Firebase Not Configured</AlertTitle>
              <AlertDescription>
                Copy <code>.env.example</code> to <code>.env.local</code> and add your Firebase Web
                App credentials, then restart the dev server.
              </AlertDescription>
            </div>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-500" />
              {mode === 'signin' ? 'Sign In to Dashboard' : 'Create Staff Account'}
            </CardTitle>
            <CardDescription>
              {mode === 'signin'
                ? 'Authenticate with your staff credentials.'
                : 'Register a new Front Office staff account.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <div className="space-y-1">
                  <Label htmlFor="reg-name">Full Name</Label>
                  <Input
                    id="reg-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter full name"
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter staff email"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={busy || !isFirebaseConfigured}
              >
                {busy ? 'Authenticating...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
              </Button>
            </form>

            {isFirebaseConfigured && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode(mode === 'signin' ? 'register' : 'signin');
                  }}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
                >
                  {mode === 'signin'
                    ? 'Need an account? Register as Front Office staff'
                    : 'Already registered? Sign in'}
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
