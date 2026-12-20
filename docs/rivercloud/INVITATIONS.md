# Inviti collaboratori RiverCloud

## Funzioni introdotte
- Creazione invito per email, con ruolo admin, developer, billing o viewer.
- Token casuale di 256 bit; nel database viene conservato soltanto l'hash SHA-256.
- Scadenza configurabile da 1 a 168 ore (default 72).
- Accettazione legata all'email verificata restituita dal provider di identità.
- Invito monouso, revocabile e consultabile senza esporre token o hash.
- Ruolo owner escluso dagli inviti: il trasferimento della proprietà richiede un flusso separato e più forte.

## Vincoli di sicurezza
- Il chiamante deve autorizzare `members:manage` prima di creare, elencare o revocare inviti.
- `verifiedEmail` deve provenire dalla sessione verificata dal provider, mai dal body HTTP del client.
- L'accettazione deve avvenire dopo autenticazione e verifica email; il token non sostituisce il login.
- Le query usano transazioni con contesto tenant e RLS.
- Il token viene restituito una sola volta al chiamante, che deve inviarlo all'indirizzo invitato tramite un canale email affidabile.
- Il servizio email, gli endpoint HTTP e l'integrazione con Supabase Auth/OIDC non sono ancora collegati.

## Stato
È un modulo server e uno schema SQL predisposti con test unitari. Non è ancora una funzione online utilizzabile dagli utenti.
