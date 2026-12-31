'use client';

import { useState, type FormEvent } from 'react';
import { Notice } from '@/components/auth/AuthForm';
import { api, messageOf } from '@/lib/api';
import { MAX_MESSAGE, SUBJECTS } from '@/lib/contact';

const box = 'w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500';
const label = 'block text-sm font-medium text-gray-700 mb-2';

export function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api('/api/contact', { body });
      setSent(true);
    } catch (err) {
      setError(messageOf(err)); // the form keeps what they wrote
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="space-y-4">
        <Notice tone="success">Thank you. We have your message and will reply by email.</Notice>
        <button type="button" onClick={() => setSent(false)} className="text-blue-600 underline text-sm">Send another message</button>
      </div>
    );
  }
  return (
    <form className="space-y-6" onSubmit={submit}>
      <div><label htmlFor="name" className={label}>Name</label><input id="name" name="name" required maxLength={100} autoComplete="name" className={box} /></div>
      <div><label htmlFor="email" className={label}>Email</label><input id="email" name="email" type="email" required maxLength={200} autoComplete="email" className={box} /></div>
      <div><label htmlFor="subject" className={label}>Subject</label><select id="subject" name="subject" className={box}>{SUBJECTS.map(s => <option key={s}>{s}</option>)}</select></div>
      <div><label htmlFor="message" className={label}>Message</label><textarea id="message" name="message" required rows={5} maxLength={MAX_MESSAGE} className={box} placeholder="Include your parcel number if it is about a delivery" /></div>
      <div className="hidden" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {error && <Notice>{error}</Notice>}
      <button type="submit" disabled={busy} className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-500 transition-colors disabled:opacity-60">{busy ? 'Sending...' : 'Send Message'}</button>
    </form>
  );
}
