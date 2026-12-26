# RiverCloud — percorso hardware e acquisti

Guida ai requisiti da validare, non lista d'acquisto né promessa di prestazioni. I modelli esatti si scelgono dopo budget, carichi, energia, rumore, raffreddamento e assistenza.

## Fase A — PC laboratorio
Scopo: sviluppare, integrare e testare, non servire clienti pubblici 24/7.

Requisiti indicativi:
- CPU moderna con almeno 8 core / 16 thread.
- RAM 64 GB consigliati; 32 GB come soglia iniziale se il budget è limitato.
- SSD NVMe 2 TB per sistema, repository, container e dataset di test.
- Secondo disco/NAS per backup; il disco interno non è un backup.
- GPU NVIDIA compatibile CUDA con almeno 16 GB VRAM per provare modelli locali contenuti; 24 GB o più offre margine, ma non garantisce prestazioni enterprise.
- Alimentatore di qualità, case ventilato e raffreddamento adeguato.
- UPS dimensionato per PC e rete.
- Ethernet cablata; router/firewall aggiornabile.

Il PC deve essere espandibile, ma non sovradimensionato prima dei benchmark. Per sviluppo CPU-only si può iniziare senza GPU dedicata.

## Fase B — nodo pilota sempre acceso
Un servizio pubblico richiede componenti distinti e ridondanza: server con ECC quando supportato, dischi ridondati, UPS, connettività business, firewall, monitoraggio, backup off-site e assistenza. Un singolo PC domestico non è un cloud aziendale affidabile.

## Fase C — cluster GPU
Prima di comprare GPU:
1. Raccogliere workload reali (modello, token input/output, richieste/minuto, concorrenza).
2. Eseguire benchmark di throughput, latenza, VRAM e consumo.
3. Confrontare costo totale di proprietà (hardware, energia, raffreddamento, rack, rete, manutenzione, ricambi) con GPU cloud a consumo.
4. Verificare rete ad alta velocità, alimentazione e raffreddamento.
5. Acquistare per fasi e mantenere capacità di failover esterna.

## Cosa chiedere ai produttori e integratori
Richiedere almeno tre offerte comparabili:
- Configurazione completa, distinta componenti e disponibilità.
- GPU, VRAM, interconnessione e benchmark sui nostri workload.
- Consumo massimo/tipico, requisiti elettrici e termici.
- Rumore, dimensioni, peso, rack e cablaggio.
- Garanzia, tempi di intervento, ricambi e assistenza in Italia/UE.
- Supporto Linux, firmware, gestione remota BMC e aggiornamenti.
- Espandibilità, compatibilità, certificazioni e condizioni di reso.
- Prezzo IVA inclusa, consegna, installazione e costi ricorrenti.
- Test di accettazione e benchmark prima del saldo finale, se negoziabili.

## Categorie di interlocutori
Produttori workstation/server GPU; integratori HPC/AI in Italia/UE; fornitori networking, rack, UPS e raffreddamento; provider GPU cloud per benchmark temporanei. Nessun produttore è stato selezionato o contattato.

## Scheda preventivo
| Voce | Da compilare |
|---|---|
| Budget massimo iniziale | Da definire |
| Budget mensile energia/connettività | Da definire |
| Workload principale | Da misurare |
| GPU e VRAM | Da benchmark |
| RAM / CPU | Da dimensionare |
| Storage e backup | Da dimensionare |
| Sede e alimentazione | Da verificare |
| Garanzia e assistenza | Da confrontare |
| Costo totale 3 anni | Da calcolare |
