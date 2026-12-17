// Server-side Telegram sticker-set importer. Keep the bot token in server env only.
export const config = { api: { bodyParser: { sizeLimit: '8kb' } } };

function parseStickerSetUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    if (!['t.me', 'www.t.me'].includes(url.hostname.toLowerCase())) return null;
    const match = url.pathname.match(/^\/(?:addstickers|addemoji)\/([A-Za-z0-9_]+)\/?$/i);
    return match?.[1] || null;
  } catch { return null; }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Metodo non consentito.' }); }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return res.status(503).json({ error: 'Import Telegram non configurato: manca TELEGRAM_BOT_TOKEN nelle variabili server.' });

  const name = parseStickerSetUrl(req.body?.url);
  if (!name) return res.status(400).json({ error: 'Link non valido. Usa t.me/addstickers/NOME oppure t.me/addemoji/NOME.' });

  try {
    const response = await fetch('https://api.telegram.org/bot' + token + '/getStickerSet?name=' + encodeURIComponent(name));
    const payload = await response.json();
    if (!response.ok || !payload.ok || !payload.result) return res.status(422).json({ error: payload.description || 'Telegram non ha restituito il pacchetto.' });

    const pack = payload.result;
    const stickers = (pack.stickers || []).filter(item =>
      !item.is_animated && !item.is_video && item.format !== 'animated' && item.format !== 'video' &&
      item.file_id && ['static', ''].includes(item.format || 'static')
    ).slice(0, 100).map(item => ({
      id: item.file_unique_id,
      fileId: item.file_id,
      emoji: item.emoji || '',
      format: item.format || 'static',
      src: '/api/stickers/telegram-file?file_id=' + encodeURIComponent(item.file_id)
    }));

    return res.status(200).json({
      title: pack.title || name,
      name: pack.name || name,
      total: (pack.stickers || []).length,
      imported: stickers.length,
      skipped: Math.max(0, (pack.stickers || []).length - stickers.length),
      stickers
    });
  } catch (error) {
    return res.status(502).json({ error: 'Errore nel collegamento a Telegram. Riprova più tardi.' });
  }
}
