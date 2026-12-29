import Head from "next/head";
import Link from "next/link";
import RiverAlphabetTranslator from "../components/RiverAlphabetTranslator";

export default function TraduttoreAlfabeti() {
  return <>
    <Head><title>Traduttore Alfabeti e Lingue · RiverSpend</title><meta name="description" content="Traduci dall'italiano in geroglifici egiziani veri, cinese, giapponese, arabo, aramaico, ebraico e sistemi didattici Maya e Aztechi." /></Head>
    <main className="min-h-screen bg-[#07111f] px-4 py-6 text-white">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm font-bold text-cyan-200 underline">← RiverSpend</Link>
        <h1 className="mt-4 text-3xl font-black">🌍 Traduttore Alfabeti e Lingue</h1>
        <p className="mt-2 text-sm leading-relaxed text-cyan-50/80">Per SpaceSignals, ScrollChat e RiverSpendSocialNetwork. Copia la traduzione e incollala dove vuoi; in SpaceSignals puoi inviarla direttamente in chat da AREA51.</p>
        <div className="mt-5"><RiverAlphabetTranslator /></div>
        <nav className="mt-5 flex flex-wrap gap-2 text-sm font-bold">
          <Link href="/riverspace-signals" className="rounded-xl bg-cyan-300 px-4 py-2.5 text-slate-950">SpaceSignals</Link>
          <Link href="/scrollchat" className="rounded-xl border border-cyan-200/50 px-4 py-2.5 text-cyan-50">ScrollChat</Link>
          <Link href="/riverspend-social-network" className="rounded-xl border border-cyan-200/50 px-4 py-2.5 text-cyan-50">RiverSpendSocialNetwork</Link>
        </nav>
      </div>
    </main>
  </>;
}
