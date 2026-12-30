'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type Role = 'sender' | 'carrier';
const does: Record<Role, string> = {
  sender: 'create parcel requests and track deliveries',
  carrier: 'add train journeys and earn by carrying parcels',
};

export default function RoleMismatchHandler({ requiredRole, currentRole }: { requiredRole: Role; currentRole: Role }) {
  const { updateUserRole } = useSimpleAuth();
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');

  const switchRole = async () => {
    setSwitching(true);
    const result = await updateUserRole(requiredRole);
    // On success this page is replaced by the one the user asked for.
    if (result.error) setError(result.error);
    setSwitching(false);
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="w-full max-w-lg text-center">
        <CardHeader>
          <CardTitle className="text-2xl">This page is for {requiredRole}s</CardTitle>
          <CardDescription>
            You are using Parcel Bridge as a {currentRole}. Switch to {requiredRole} to {does[requiredRole]}. You can switch back at any time.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <Button onClick={switchRole} disabled={switching} className="w-full" size="lg">
            {switching ? 'Switching...' : `Switch to ${requiredRole}`}
          </Button>
          <Button variant="outline" asChild className="w-full"><Link href="/dashboard">Back to dashboard</Link></Button>
        </CardContent>
      </Card>
    </div>
  );
}
