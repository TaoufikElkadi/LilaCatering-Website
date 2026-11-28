import Image from 'next/image';
import { adminConfigured } from '@/lib/admin-auth';
import LoginForm from '../_components/LoginForm';

export const dynamic = 'force-dynamic';

export default function AdminLoginPage() {
  const configured = adminConfigured();
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image src="/logo-mark.png" alt="Lila Catering" width={72} height={72} className="mb-5 h-16 w-auto" priority />
          <p className="text-[11px] uppercase tracking-[0.35em] text-[#C19A5B]">Lila Catering</p>
          <h1 className="mt-2 text-3xl text-[#241E19]">Prijsbeheer</h1>
        </div>
        <div className="rounded-2xl border border-[#241E19]/10 bg-white/70 p-6 shadow-[0_10px_40px_-20px_rgba(36,30,25,0.35)] sm:p-8">
          {configured ? (
            <LoginForm />
          ) : (
            <div role="alert" className="text-center">
              <p className="text-lg">De beheeromgeving is nog niet geconfigureerd.</p>
              <p className="mt-2 text-sm text-[#241E19]/65">
                Inloggen is niet mogelijk zolang ADMIN_USERS en ADMIN_SESSION_SECRET niet zijn ingesteld.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
