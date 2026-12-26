const TOPICS = {
  generale: 'notizie Italia mondo attualità',
  arte: 'arte mostre musei artisti cultura Italia',
};

function decodeXml(value = '') {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function tag(xml, name) {
  const match = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i'));
  return match ? decodeXml(match[1].trim()) : '';
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito' });
  const topic = String(req.query.topic || 'generale');
  if (!Object.prototype.hasOwnProperty.call(TOPICS, topic)) return res.status(400).json({ error: 'Tematica non valida' });
  const query = encodeURIComponent(TOPICS[topic] + ' when:1d');
  const url = 'https://news.google.com/rss/search?q=' + query + '&hl=it&gl=IT&ceid=IT:it';
  try {
    const response = await fetch(url, { headers: { 'User-Agent': 'RiverWorldLive/1.0' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Google News ha risposto con stato ' + response.status);
    const xml = await response.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 20).map(match => {
      const item = match[1];
      const published = tag(item, 'pubDate');
      let publishedAt = null;
      if (published) {
        const parsed = new Date(published);
        if (!Number.isNaN(parsed.getTime())) publishedAt = parsed.toISOString();
      }
      return { title: tag(item, 'title'), link: tag(item, 'link'), publishedAt, source: tag(item, 'source') };
    }).filter(item => {
      try { return item.title && item.link && new URL(item.link).hostname === 'news.google.com'; }
      catch { return false; }
    });
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ provider: 'Google News RSS', topic, items });
  } catch (error) {
    return res.status(502).json({ error: 'Feed Google News non raggiungibile', detail: error.message });
  }
}
