'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { KeyRound, ArrowRight } from 'lucide-react';

/**
 * Crew Landing (`weds.tharo.tech/<slug>/crew`):
 * Lets a runner paste their 72-hour pass token when arriving from unified OTP login.
 */
export default function WeddingCrewTokenEntryPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const [token, setToken] = useState('');

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = token.trim();
    if (!clean) return;
    router.push(`/weds/${encodeURIComponent(String(params?.slug || ''))}/crew/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-white flex items-center justify-center p-4">
      <form
        onSubmit={handleGo}
        className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 p-6 space-y-4"
      >
        <div className="space-y-1 text-center">
          <KeyRound className="w-7 h-7 text-emerald-400 mx-auto" />
          <h1 className="text-lg font-bold">Open Ground Crew Desk</h1>
          <p className="text-xs text-slate-400">
            Open the direct 72-hour link sent by your Planner, or paste your pass token below.
          </p>
        </div>
        <input
          type="text"
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste pass token"
          className="w-full h-11 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm font-mono text-white"
        />
        <button
          type="submit"
          className="w-full h-11 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>Continue</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
