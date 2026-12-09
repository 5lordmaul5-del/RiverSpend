import Head from 'next/head';
import Link from 'next/link';

const sections = [
  ['1. Ambito e accettazione', 'Queste condizioni costituiscono una bozza generale per i servizi RiverSpend, tra cui RiverSpendShop, ScrollChat e SpaceSignals. L’uso dei singoli servizi potrà richiedere condizioni aggiuntive. Prima dell’attivazione pubblica dovranno essere completati i dati del titolare e verificati i testi da un professionista. L’accettazione dovrà essere espressa, informata e riferita alla versione mostrata.'],
  ['2. Account e sicurezza', 'L’utente è tenuto a fornire informazioni corrette, custodire le credenziali e avvisare tempestivamente in caso di accesso non autorizzato. È vietato utilizzare i servizi per frodi, impersonificazione, molestie, minacce, spam, violazioni di legge o elusione delle misure di sicurezza.'],
  ['3. Contenuti, foto e video', 'L’utente conserva i diritti sui contenuti che crea o carica, nei limiti dei diritti di terzi. L’utente dichiara di disporre delle autorizzazioni necessarie e concede a RiverSpend una licenza non esclusiva, gratuita, limitata alla durata della disponibilità del contenuto e al territorio necessario per ospitarlo, riprodurlo tecnicamente, convertirlo, mostrarlo e distribuirlo tramite il servizio scelto e le sue funzioni di condivisione. La licenza termina quando il contenuto viene rimosso, fatti salvi copie tecniche temporanee, backup e obblighi di conservazione previsti dalla legge. Nessun trasferimento automatico della proprietà dei contenuti a RiverSpend.'],
  ['4. Marchi e proprietà intellettuale', 'I marchi RiverSpend, RiverSpendShop, ScrollChat, SpaceSignals, i loghi, il software, il design e i materiali originali della piattaforma sono tutelati e non possono essere copiati, modificati, distribuiti o utilizzati commercialmente senza autorizzazione del titolare. Restano salvi i diritti degli utenti e dei terzi sui rispettivi materiali.'],
  ['5. Regole di condotta e moderazione', 'Non sono ammessi contenuti illeciti, contraffatti, ingannevoli, discriminatori, diffamatori, che violino privacy o copyright, né contenuti che sfruttino minori o promuovano attività pericolose. RiverSpend potrà limitare la visibilità, rimuovere contenuti o sospendere account in presenza di motivi legittimi, applicando procedure di segnalazione, motivazione e contestazione quando richieste dalla normativa applicabile.'],
  ['6. Marketplace e transazioni', 'Le condizioni specifiche di RiverSpendShop disciplineranno il rapporto tra acquirenti e venditori, pagamenti, consegne, resi, rimborsi, garanzie e obblighi dei venditori professionali. Le presenti condizioni generali non sostituiscono le informazioni precontrattuali né i diritti inderogabili riconosciuti ai consumatori.'],
  ['7. Privacy e dati personali', 'Il trattamento dei dati personali sarà descritto nell’Informativa Privacy dedicata, che dovrà indicare titolare, finalità, basi giuridiche, destinatari, tempi di conservazione, trasferimenti, diritti e contatti. I dati potranno essere conservati nei limiti necessari per obblighi di legge, sicurezza e accertamento, esercizio o difesa di diritti. Questa sezione non sostituisce l’informativa GDPR.'],
  ['8. Disponibilità e responsabilità', 'RiverSpend adotterà misure ragionevoli per mantenere i servizi sicuri e disponibili, ma potranno verificarsi manutenzioni, interruzioni o malfunzionamenti. Nessuna clausola esclude o limita responsabilità che non possono essere escluse o limitate per legge, inclusi i diritti inderogabili dei consumatori.'],
  ['9. Segnalazioni, reclami e controversie', 'Gli utenti potranno utilizzare i canali di assistenza e segnalazione indicati nell’app per comunicare problemi, contenuti illeciti o contestare misure di moderazione. Le controversie saranno affrontate inizialmente tramite un tentativo di soluzione amichevole, senza pregiudicare il diritto di rivolgersi alle autorità competenti o al giudice. Per i consumatori si applicheranno il foro e le tutele inderogabili previsti dalla legge. Per gli utenti non consumatori, la legge applicabile e il foro competente dovranno essere specificati dopo verifica legale, tenendo conto delle norme inderogabili.'],
  ['10. Modifiche e versione', 'Le condizioni potranno essere aggiornate per ragioni tecniche, organizzative o normative. Le modifiche sostanziali saranno comunicate e, quando necessario, sottoposte a nuova accettazione. La piattaforma conserverà la versione accettata e la relativa data nei limiti consentiti dalla legge.'],
];

export default function LegalCenter() {
  return <>
    <Head><title>RiverSpend Legal Center</title><meta name="description" content="Condizioni generali e tutela dell'ecosistema RiverSpend." /></Head>
    <main className="min-h-screen bg-[#eef7f7] px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm font-bold text-teal-800 underline">← Torna a RiverSpend</Link>
        <header className="mt-5 rounded-3xl bg-gradient-to-br from-[#063b49] to-[#087c83] p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[.22em] text-cyan-200">YOUR SHOP • YOUR FLOW</p>
          <h1 className="mt-2 text-3xl font-black">RiverSpend Legal Center</h1>
          <p className="mt-3 text-sm leading-6 text-cyan-50">Condizioni generali, tutela dei marchi, contenuti e gestione delle controversie.</p>
          <span className="mt-4 inline-flex rounded-full border border-amber-200/50 bg-amber-200/10 px-3 py-1 text-xs font-bold text-amber-100">BOZZA DI LAVORO · NON ANCORA VALIDATA</span>
        </header>
        <section className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          <strong>Avvertenza importante.</strong> Questa è una bozza operativa per predisporre le app. Non è ancora un contratto pronto per la pubblicazione. Prima dell'uso pubblico un avvocato dovrà completare identità e recapiti del titolare, legge applicabile, foro, procedure DSA, privacy, cookie, regole marketplace e condizioni specifiche di ciascun servizio.
        </section>
        <nav className="mt-5 rounded-2xl border border-teal-100 bg-white p-4">
          <h2 className="font-black">Servizi interessati</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">RiverSpendShop · ScrollChat · SpaceSignals · RiverSpend Social Network e future applicazioni RiverSpend.</p>
        </nav>
        <div className="mt-5 space-y-3">
          {sections.map(([title, body]) => <section key={title} className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
            <h2 className="font-black text-teal-950">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-700">{body}</p>
          </section>)}
        </div>
        <footer className="mt-6 rounded-2xl bg-slate-900 p-5 text-xs leading-5 text-slate-300">
          Documento preliminare RiverSpend · Da completare con titolare, contatti, date di efficacia e allegati specifici. Nessuna rinuncia ai diritti inderogabili previsti dalla legge.
        </footer>
      </div>
    </main>
  </>;
}
