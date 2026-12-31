# RiverSpend Pay — Membership foundation

## Stato
- Implementazione iniziale su branch `feature/riverspend-membership-sandbox`.
- Modalità predefinita: `disabled`.
- Checkout accettato soltanto quando `RIVERSPEND_BILLING_MODE=test` e `STRIPE_SECRET_KEY` inizia con `sk_test_`.
- Nessun prezzo viene seedato o pubblicato automaticamente.
- Nessun pagamento reale, piano attivo o addebito ricorrente viene avviato.
- La migration non è stata applicata al database Supabase di produzione.

## Componenti
- `/riverpay-membership`: pagina di anteprima.
- `GET /api/membership/plans`: catalogo pubblico dei piani pubblicati.
- `POST /api/membership/create-checkout`: checkout Stripe Subscription in modalità test, con autenticazione Supabase.
- `POST /api/membership/webhook`: verifica firma Stripe e sincronizza gli eventi subscription.
- `supabase/migrations/202612310001_riverspend_memberships.sql`: tabelle piani, abbonamenti e audit eventi.

## Variabili server-side
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (solo server; non usare mai NEXT_PUBLIC)
- `STRIPE_SECRET_KEY` (solo test key durante il collaudo)
- `STRIPE_MEMBERSHIP_WEBHOOK_SECRET` (endpoint webhook test dedicato)
- `RIVERSPEND_BILLING_MODE=test` soltanto durante il collaudo autorizzato
- `NEXT_PUBLIC_SITE_URL`

Non configurare chiavi live né `RIVERSPEND_BILLING_MODE=live` in questa fase.

## Prima di un collaudo
1. Revisione della migration e delle policy RLS.
2. Applicazione della migration soltanto dopo approvazione esplicita.
3. Creazione manuale di piani di test e controllo degli importi/periodi.
4. Configurazione di un endpoint webhook Stripe test.
5. Test di pagamento riuscito, pagamento fallito, annullamento, rinnovo, evento duplicato e accesso utente non proprietario.
6. Verifica che il webhook sia idempotente e che le autorizzazioni app leggano solo abbonamenti validi.
7. Test su preview Vercel; nessuna attivazione in produzione.

## Limiti
Questa prima consegna è la base tecnica, non un servizio pronto per incassare. Mancano ancora il portale cliente per gestire/cancellare il piano, rimborsi/contestazioni, fatturazione e fiscalità, riconciliazione, policy di prezzo definitive e integrazione delle autorizzazioni in ciascuna app. Le regole Apple/Google per acquisti digitali in-app vanno verificate prima di pubblicare pagamenti nelle app native.
