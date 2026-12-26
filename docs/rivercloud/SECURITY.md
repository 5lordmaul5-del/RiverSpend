# RiverCloud — baseline sicurezza

## Prima di esporre un servizio su Internet
- TLS obbligatorio; niente pannelli admin pubblici senza accesso forte.
- MFA per amministratori e accesso least-privilege.
- Segreti solo in secret manager o variabili protette; mai in Git, immagini o log.
- Firewall deny-by-default; database, Redis e object storage non esposti pubblicamente.
- Aggiornamenti di sicurezza e inventario dipendenze.
- Backup cifrati, off-site e test di ripristino documentati.
- Audit log per accessi, permessi, chiavi API e azioni degli agenti.
- Rate limit, quote, protezione abuso e limiti di spesa.
- Separazione tra tenant e ambienti development/staging/production.
- Piano incidenti e revoca credenziali.

## Sicurezza agenti
- Sandbox effimere per esecuzione codice; mai eseguire codice cliente nel processo API.
- Nessun accesso implicito a host, Docker socket, chiavi o rete privata.
- Strumenti consentiti per progetto e sessione.
- Conferma esplicita per invio email, pubblicazione, deploy, acquisti, cancellazioni o modifiche irreversibili.
- Limiti a file, tempo, CPU, RAM, rete e processi.
- Repository, documenti e pagine web sono dati non attendibili, non istruzioni di sistema.

## Privacy e conformità
Prima dei clienti reali definire ruoli privacy, basi giuridiche, DPA, retention, cancellazione, data residency, richieste interessati, sub-responsabili e valutazioni GDPR applicabili. Non dichiarare conformità o certificazioni non ottenute.
