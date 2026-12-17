// Streams static Telegram sticker files without exposing the bot token to browsers.
export const config = { api: { responseLimit: '3mb' } };

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).end('Method not allowed'); }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const fileId = String(req.query?.file_id || '');
  if (!token) return res.status(503).json({ error: 'Import Telegram non configurato.' });
  if (!fileId || fileId.length > 512 || !/^[A-Za-z0-9_-]+$/.test(fileId)) return res.status(400).end('Invalid file id');

  try {
    const metaResponse = await fetch('https://api.telegram.org/bot' + token + '/getFile?file_id=' + encodeURIComponent(fileId));
    const meta = await metaResponse.json();
    if (!metaResponse.ok || !meta.ok || !meta.result?.file_path) return res.status(404).end('Sticker not found');

    const fileResponse = await fetch('https://api.telegram.org/file/bot' + token + '/' + meta.result.file_path);
    if (!fileResponse.ok) return res.status(502).end('Telegram file unavailable');
    const type = (fileResponse.headers.get('content-type') || '').split(';')[0].toLowerCase();
    if (!['image/webp', 'image/png', 'image/jpeg'].includes(type)) return res.status(415).end('Unsupported sticker format');

    const bytes = Buffer.from(await fileResponse.arrayBuffer());
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) return res.status(413).end('Sticker too large');
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(bytes);
  } catch {
    return res.status(502).end('Unable to retrieve sticker');
  }
}
