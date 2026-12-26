import Head from 'next/head';
import Link from 'next/link';

const apps = [
  { href: '/riverssbank', name: 'Bank', label: 'RiverSSBank', icon: '🏦' },
  { href: '/riverssmoney', name: 'Money', label: 'RiverSSMoney', icon: '🪙' },
  { href: '/riversspay', name: 'Pay', label: 'RiverSSPay', icon: '💳' }
];

export default function FinancialAppShell({ title, description, eyebrow, icon, children }) {
  return (
    <>
      <Head>
        <title>{title} · RiverSpend</title>
        <meta name="description" content={description} />
        <meta name="theme-color" content="#062b45" />
      </Head>
      <main className="min-h-screen bg-[#061b2b] text-white">
        <div className="mx-auto min-h-screen max-w-5xl px-4 pb-12 pt-5 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <Link href="/app" className="text-sm font-bold text-cyan-200 hover:text-white">← App RiverSpend</Link>
            <span className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] text-cyan-100">RiverSpend Finance</span>
          </div>
          <header className="relative mt-5 overflow-hidden rounded-[2rem] border border-cyan-200/20 bg-gradient-to-br from-[#123c59] via-[#0b2b43] to-[#132c3b] p-5 shadow-2xl sm:p-8">
            <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full border border-cyan-200/10" />
            <div className="pointer-events-none absolute -right-3 -top-7 h-36 w-36 rounded-full border border-amber-300/10" />
            <div className="relative flex items-center gap-4">
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-cyan-200/25 bg-[#061b2b]/60 text-4xl shadow-lg">{icon}</div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[.24em] text-amber-300">{eyebrow}</div>
                <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
              </div>
            </div>
            <p className="relative mt-5 max-w-3xl text-sm leading-6 text-cyan-50/90 sm:text-base">{description}</p>
          </header>
          <nav aria-label="App finanziarie RiverSpend" className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-cyan-200/15 bg-[#0b2b43] p-2">
            {apps.map((app) => {
              const active = app.label === title;
              return <Link key={app.href} href={app.href} aria-current={active ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center rounded-xl px-2 py-2 text-center transition ${active ? 'bg-cyan-400 text-[#062b45] shadow-lg' : 'text-cyan-100 hover:bg-white/10'}`}>
                <span className="text-lg">{app.icon}</span><span className="text-xs font-black">{app.name}</span>
              </Link>;
            })}
          </nav>
          <div className="mt-5 space-y-4">{children}</div>
          <footer className="mt-8 border-t border-cyan-100/10 pt-5 text-center text-xs leading-5 text-slate-400">
            RiverSpend Finance · Un'unica identità, tre servizi collegati. Le funzioni finanziarie reali saranno attivate solo con provider e autorizzazioni adeguati.
          </footer>
        </div>
      </main>
    </>
  );
}
