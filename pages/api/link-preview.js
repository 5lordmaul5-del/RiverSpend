import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
  }
  if (family === 6) {
    const v = address.toLowerCase();
    return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') ||
      v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') ||
      v.startsWith('::ffff:127.') || v.startsWith('::ffff:10.');
  }
  return true;
}
async function validateUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) throw new Error('URL non consentito');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('Host non consentito');
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true, verbatim: true })).map(x => x.address);
  if (!addresses.length || addresses.some(isPrivateAddress)) throw new Error('Destinazione non consentita');
  return url;
}
function decode(value = '') {
  return value.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
}
function meta(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp('<meta[^>]+(?:property|name)=["\\']' + escaped + '["\\'][^>]+content=["\\']([^"\\']*)["\\'][^>]*>', 'i'),
    new RegExp('<meta[^>]+content=["\\']([^"\\']*)["\\'][^>]+(?:property|name)=["\\']' + escaped + '["\\'][^>]*>', 'i')
  ];
  for (const pattern of patterns) { const match = html.match(pattern); if (match) return decode(match[1]); }
  return '';
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  const raw = typeof req.query.url === 'string' ? req.query.url : '';
  if (!raw || raw.length > 2048) return res.status(400).json({ error: 'Link non valido.' });
  try {
    let target = await validateUrl(raw);
    let response;
    for (let redirects = 0; redirects <= 3; redirects += 1) {
      response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(7000), headers: { 'User-Agent': 'RiverSpendLinkPreview/1.0', Accept: 'text/html,application/xhtml+xml' } });
      if (![301,302,303,307,308].includes(response.status)) break;
      const location = response.headers.get('location');
      if (!location || redirects === 3) throw new Error('Reindirizzamento non valido');
      target = await validateUrl(new URL(location, target).toString());
    }
    if (!response?.ok || !/^text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type') || '')) {
      return res.status(200).json({ url: target.toString(), title: target.hostname, description: '', image: '', siteName: target.hostname });
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Pagina non leggibile');
    const chunks = []; let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024 * 1024) { await reader.cancel(); break; }
      chunks.push(value);
    }
    const html = Buffer.concat(chunks).toString('utf8');
    const titleTag = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,''])[1].replace(/<[^>]+>/g, ' '));
    const title = meta(html, 'og:title') || meta(html, 'twitter:title') || titleTag || target.hostname;
    const description = (meta(html, 'og:description') || meta(html, 'description') || meta(html, 'twitter:description')).slice(0, 360);
    const rawImage = meta(html, 'og:image') || meta(html, 'og:image:url') || meta(html, 'twitter:image');
    let image = '';
    if (rawImage) {
      try { const candidate = await validateUrl(new URL(rawImage, target).toString()); image = candidate.toString(); } catch {}
    }
    return res.status(200).json({ url: target.toString(), title: title.slice(0, 180), description, image, siteName: (meta(html, 'og:site_name') || target.hostname).slice(0, 100) });
  } catch {
    return res.status(200).json({ url: raw, title: '', description: '', image: '', siteName: '' });
  }
}
