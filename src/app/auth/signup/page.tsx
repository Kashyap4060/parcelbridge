'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { isSetUp, resendConfirmation } from '@/lib/simpleAuth';
import { normalizePhone } from '@/lib/validation';
import { AuthPage, Field, Notice } from '@/components/auth/AuthForm';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { Button } from '@/components/ui/button';

const empty = { firstName: '', lastName: '', email: '', phone: '', password: '', confirmPassword: '' };

export default function SignupPage() {
  const router = useRouter();
  const { signUp, isAuthenticated, user } = useSimpleAuth();
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Partial<typeof empty>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resendNote, setResendNote] = useState('');

  useEffect(() => {
    if (isAuthenticated) router.replace(isSetUp(user) ? '/dashboard' : '/auth/select-role');
  }, [isAuthenticated, user, router]);

  const change = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: value }));
    setErrors(x => ({ ...x, [name]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems: Partial<typeof empty> = {};
    if (!form.firstName.trim()) problems.firstName = 'Enter your first name';
    if (!form.lastName.trim()) problems.lastName = 'Enter your last name';
    if (!normalizePhone(form.phone)) problems.phone = 'Enter a valid 10-digit mobile number';
    if (form.password.length < 8) problems.password = 'Use at least 8 characters';
    if (form.password !== form.confirmPassword) problems.confirmPassword = 'Passwords do not match';
    setErrors(problems);
    if (Object.keys(problems).length) return;

    setBusy(true);
    setFailure('');
    const result = await signUp(form);
    setBusy(false);
    if (result.error) setFailure(result.error);
    else if (result.needsEmailConfirmation) setSent(true);
  };

  if (sent) {
    return (
      <AuthPage title="Check your email" subtitle={<>We sent a link to <strong>{form.email.trim()}</strong>. Open it to finish creating your account.</>}>
        <div className="space-y-4 text-center text-sm">
          <p className="text-muted-foreground">Nothing there? Look in spam, or send it again.</p>
          {resendNote && <Notice tone={resendNote === 'Sent.' ? 'success' : 'error'}>{resendNote}</Notice>}
          <Button variant="outline" onClick={async () => setResendNote((await resendConfirmation(form.email)).error ?? 'Sent.')}>Send again</Button>
          <p><Link href="/auth/login" className="font-medium text-blue-600 hover:underline">Go to sign in</Link></p>
        </div>
      </AuthPage>
    );
  }

  const field = (name: keyof typeof empty, label: string, extra: object = {}) => (
    <Field label={label} name={name} required value={form[name]} onChange={change} error={errors[name]} {...extra} />
  );
  return (
    <AuthPage title="Create your account" subtitle={<>Or <Link href="/auth/login" className="font-medium text-blue-600 hover:underline">sign in to your existing account</Link></>}>
      <GoogleButton />
      <form className="space-y-5" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-4">
          {field('firstName', 'First name', { autoComplete: 'given-name' })}
          {field('lastName', 'Last name', { autoComplete: 'family-name' })}
        </div>
        {field('email', 'Email address', { type: 'email', autoComplete: 'email' })}
        {field('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel', placeholder: '98765 43210', hint: 'Shared only with the person carrying or sending your parcel' })}
        {field('password', 'Password', { type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters' })}
        {field('confirmPassword', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
        {failure && <Notice>{failure}</Notice>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Creating account...' : 'Create account'}</Button>
        <p className="text-center text-xs text-muted-foreground">
          By creating an account, you agree to our <Link href="/terms" className="text-blue-600 hover:underline">Terms of Service</Link> and{' '}
          <Link href="/privacy" className="text-blue-600 hover:underline">Privacy Policy</Link>.
        </p>
      </form>
    </AuthPage>
  );
}
