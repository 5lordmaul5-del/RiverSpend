# RiverPay + RiverBank — architettura operativa e perimetro

## Obiettivo di prodotto
RiverPay è il checkout e l'orchestratore di pagamento con marchio RiverSpend. RiverBank è il registro contabile e la vista dei fondi regolati. Il marchio e l'esperienza possono essere RiverSpend anche quando il trasferimento effettivo viene eseguito da un prestatore autorizzato.

## Flussi che RiverPay deve poter offrire
1. Carte di credito, debito e prepagate (incluse carte Postepay compatibili): pagina di checkout ospitata o campi tokenizzati dal PSP. RiverSpend non deve ricevere né memorizzare PAN completo o CVV.
2. Bonifico SEPA ordinario e istantaneo: istruzioni e identificativo univoco della causale; conferma solo da notifica bancaria/PSP firmata e riconciliata, mai da screenshot o dichiarazione del cliente.
3. Pagamento da conto via open banking/PIS: consenso esplicito e autenticazione presso il prestatore del pagatore; nessuna raccolta di password bancarie.
4. Wallet e altri metodi: solo se abilitati contrattualmente dal partner e nel paese del pagatore.
5. Campagne RS Spons: stessa checkout session, con ordine, importo, valuta, stato, ricevuta e riferimento contabile.

## RiverBank: ledger, non finta banca
- Ledger a partita doppia per registrare importi dovuti, incassati, commissioni, rimborsi, chargeback e payout.
- Ogni movimento conserva provider reference, ordine, valuta, timestamp, stato e chiave di idempotenza.
- I saldi visualizzati sono derivati da movimenti riconciliati; non rappresentano depositi bancari custoditi da RiverSpend.
- Fondi dei clienti e dei venditori non vanno mescolati con la liquidità operativa.
- Nessun trasferimento o prelievo può essere simulato come completato senza conferma del circuito di regolamento.

## Perimetro di autorizzazione
Per prestare in proprio servizi di pagamento o emettere moneta elettronica servono la forma societaria, requisiti patrimoniali/organizzativi, autorizzazione e vigilanza applicabili. La via iniziale realistica è un contratto con un PSP/EMI autorizzato che supporti marketplace e split/payout; RiverSpend controlla UI, ordini, logica commerciale, riconciliazione e report, mentre il partner esegue il movimento monetario. Una licenza propria può essere valutata in una fase successiva con capitale e struttura adeguati.

## Stati di pagamento
`created -> pending_customer_action -> processing -> succeeded | failed | expired`
Rimborsi e chargeback sono eventi separati e collegati al pagamento originale. Webhook firmati, idempotenza, audit e riconciliazione sono obbligatori.

## Sequenza di realizzazione
1. Definire il modello merchant of record / marketplace e chi riceve legalmente i fondi.
2. Selezionare un PSP/EMI autorizzato con carte, prepagate, SEPA Instant, bonifici, marketplace e payout.
3. Implementare checkout hosted/tokenized e webhook verificati.
4. Creare schema ledger e riconciliazione in RiverDatabase.
5. Collegare RiverSpendShop e RS Spons a RiverPay con ordini e riferimenti univoci.
6. Implementare rimborsi, chargeback, report, limiti, AML/KYC e supporto secondo il ruolo effettivo di RiverSpend e del partner.
7. Collaudare in sandbox, poi live con importi minimi e approvazione del proprietario.

## Divieti tecnici
- Non raccogliere credenziali di home banking.
- Non memorizzare dati completi carta o CVV.
- Non dichiarare ricevuti fondi prima della conferma autenticata del PSP/banca.
- Non mostrare crediti demo come denaro reale.
- Non usare account personali come sostituto dell'infrastruttura regolamentata per incassi di terzi.
