const diagrams = [
  {title:"Nodo semplice",steps:["Incrocia il capo libero sopra la corda.","Passa il capo sotto e dentro l'anello.","Tira i due lati per assestarlo."],kind:"simple"},
  {title:"Nodo barcaiolo",steps:["Avvolgi la cima attorno al palo.","Incrocia la cima sopra il primo giro.","Passa il capo sotto l'incrocio e assesta."],kind:"clove"},
  {title:"Gassa d'amante",steps:["Forma un piccolo occhiello sul dormiente.","Fai passare il capo nell'occhiello dal basso.","Gira attorno al dormiente e rientra nell'occhiello."],kind:"bowline"}
];
function KnotSketch({kind}) {
  const common={fill:"none",stroke:"#f5d477",strokeWidth:5,strokeLinecap:"round",strokeLinejoin:"round"};
  return <svg viewBox="0 0 220 110" role="img" aria-label="Schema illustrativo del nodo" className="h-24 w-full">
    <path d="M8 55 H212" stroke="#71856a" strokeWidth="2" strokeDasharray="5 5"/>
    {kind==="simple"&&<><path d="M12 78 C60 78 55 18 105 28 C150 37 108 88 165 78 L208 78" {...common}/><path d="M90 24 C70 4 48 30 67 48 C83 64 105 54 110 35" {...common}/></>}
    {kind==="clove"&&<><path d="M10 55 H210" stroke="#9ca3af" strokeWidth="13" strokeLinecap="round"/><path d="M20 92 C45 92 55 18 110 28 C165 38 160 92 198 92" {...common}/><path d="M45 15 C88 10 92 100 135 94 C177 88 160 10 202 15" {...common}/></>}
    {kind==="bowline"&&<><path d="M12 80 C45 80 50 22 95 25 C145 28 135 88 185 80 L210 80" {...common}/><path d="M95 25 C55 5 35 45 70 60 C95 72 125 55 120 38" {...common}/><path d="M120 38 C155 12 185 38 170 60" {...common}/></>}
  </svg>;
}
export default function SignalsKnotIllustrations() {
  return <section className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
    <h4 className="text-base font-black text-amber-200">🪢 Nodi: schemi illustrativi e sequenza</h4>
    <p className="mt-2 text-xs leading-relaxed text-emerald-50/75">Disegni schematici per riconoscere i passaggi: non sono istruzioni per arrampicata, soccorso o sospensione di persone.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-3">
      {diagrams.map(item=><article key={item.kind} className="rounded-xl border border-white/10 bg-[#263b2a] p-3">
        <h5 className="text-sm font-black text-amber-100">{item.title}</h5><KnotSketch kind={item.kind}/>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-emerald-50/85">{item.steps.map(s=><li key={s}>{s}</li>)}</ol>
      </article>)}
    </div>
  </section>;
}