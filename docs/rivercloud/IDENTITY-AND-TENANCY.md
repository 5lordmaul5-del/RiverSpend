# RiverCloud Identity e isolamento aziende

## Stato
È stata aggiunta una prima implementazione del confine applicativo:
- verifica del principal autenticato delegata a un identity provider attendibile;
- lookup dell'appartenenza aziendale in PostgreSQL;
- controllo di ruolo e permesso;
- transazione con contesto tenant impostato localmente per attivare RLS;
- accesso negato se l'identità, il tenant, la membership o il database non sono validi.

## Flusso richiesto
1. Il client presenta una sessione/token emesso da un identity provider.
2. Un componente di autenticazione server verifica firma, issuer, audience, scadenza e stato della sessione.
3. Il server ricava il subject verificato; non accetta un subject dichiarato nel body.
4. Il server seleziona il tenant richiesto e apre una transazione PostgreSQL.
5. Il server imposta il tenant con `set_config(..., true)`, quindi legge la membership in quello scope RLS.
6. Solo una membership attiva in un tenant attivo può proseguire; il ruolo deve autorizzare l'azione.
7. La transazione viene chiusa e il contesto tenant viene eliminato automaticamente.

## Confine di sicurezza ancora da completare
- Il modulo non verifica token JWT e non crea sessioni.
- Non è ancora collegato a un pool PostgreSQL reale.
- Il pool runtime deve essere un ruolo dedicato, non proprietario delle tabelle, non superuser e senza BYPASSRLS.
- Le credenziali di migrazione devono essere separate da quelle runtime.
- Va definito il provider di identità (ad esempio Supabase Auth oppure un provider OIDC) prima di implementare login e sessioni.
- Prima di dati reali servono test d'integrazione con due tenant, verifica RLS, backup e ripristino.

Nessuna autenticazione pubblica o console aziendale è dichiarata pronta.
