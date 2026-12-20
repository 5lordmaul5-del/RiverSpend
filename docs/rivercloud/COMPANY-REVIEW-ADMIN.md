# Revisione delle aziende RiverSpendShop

## Accesso amministratore

La pagina di revisione è `/azienda/admin`. L'interfaccia non concede privilegi: ogni richiesta passa da `/api/rivercloud/companies/review`, che verifica il JWT con Supabase Auth e accetta solo utenti con uno dei seguenti valori nei **metadati applicativi protetti** (`app_metadata`):

- `role: "admin"`
- `role: "super_admin"`
- `roles: ["admin"]`
- `roles: ["super_admin"]`

Non usare `user_metadata`: l'utente può modificarlo autonomamente. Il ruolo deve essere assegnato da un amministratore fidato tramite Supabase Dashboard / Admin API, mai dalla pagina pubblica.

## Variabile server

Configurare sul deployment Next.js, esclusivamente lato server:

`RIVERSPEND_SUPABASE_SERVICE_ROLE_KEY`

È la service-role key del progetto Supabase RiverSpend già in uso. Non deve avere prefisso `NEXT_PUBLIC_`, non deve essere inserita nel browser, nel repository, nei log o inviata agli utenti. La route restituisce 503 finché la variabile non è configurata.

Le chiavi pubbliche già usate dall'app restano:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (oppure la vecchia `NEXT_PUBLIC_SUPABASE_ANON_KEY` se ancora configurata)

## Azioni e limiti

- GET: mostra al massimo 100 richieste con stato `pending`.
- PATCH: consente solo `active`, `rejected` o `suspended`; la revisione aggiorna solo una richiesta ancora `pending`.
- L'approvazione abilita le policy RLS già previste per la pubblicazione professionale.
- La pagina non sostituisce la verifica documentale, fiscale o legale: l'amministratore deve effettuare i controlli previsti prima di approvare.
- Non è ancora implementata una cronologia completa delle decisioni né l'invito dei collaboratori attraverso le nuove membership Supabase.

## Collaudo richiesto

Prima del rilascio:
1. assegnare il ruolo amministratore protetto a un account interno autorizzato;
2. configurare la service-role key solo nell'ambiente server;
3. verificare che un account normale riceva 403 e che un utente anonimo riceva 401;
4. verificare approvazione e rifiuto su una richiesta di test controllata;
5. provare pubblicazione professionale con azienda attiva e confermare che un'azienda pending/rejected non possa pubblicare.
