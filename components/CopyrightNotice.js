// Avviso breve diritti d'autore prima di pubblicare foto, video o musica.
// Testo originale RiverSpend. Link assoluto: la pagina regole e il modulo
// segnalazioni vivono su www.riverspend.com (isolamento SpaceSignals intatto).
export default function CopyrightNotice({ dark = false, compact = false }) {
  return (
    <p style={{
      margin: compact ? '8px 0' : '12px 0', padding: '10px 12px', borderRadius: 12,
      fontSize: 13, lineHeight: 1.5,
      background: dark ? 'rgba(251,191,36,.12)' : '#fff8e8',
      border: dark ? '1px solid rgba(251,191,36,.35)' : '1px solid #ecd9a8',
      color: dark ? '#fef3c7' : '#5b4a1f',
    }}>
      ©️ Pubblica solo foto, video e musica tuoi o con permesso di chi ne ha i diritti.
      I contenuti di altri senza permesso possono essere rimossi e i guadagni bloccati.{' '}
      <a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer"
        style={{ fontWeight: 800, color: dark ? '#fde68a' : '#087f83' }}>
        Regole diritti d'autore e guadagni
      </a>{' · '}
      <a href="https://www.riverspend.com/diritti-autore#segnala" target="_blank" rel="noreferrer"
        style={{ fontWeight: 800, color: dark ? '#fde68a' : '#087f83' }}>
        🚩 Segnala una violazione
      </a>{' · '}
      <a href="https://www.riverspend.com/guadagni-creatori" target="_blank" rel="noreferrer"
        style={{ fontWeight: 800, color: dark ? '#fde68a' : '#087f83' }}>
        🪙 Monete e Soldi di Carta (in arrivo)
      </a>
    </p>
  );
}
