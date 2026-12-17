import fs from 'fs';
import path from 'path';

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  const file = fs.readFileSync(path.join(process.cwd(), 'public/icons/space-signals-app.svg'), 'utf8');
  const match = file.match(/href="data:image\/([a-zA-Z0-9.+-]+);base64,([^"]+)"/);
  if (!match) return res.status(404).end('Share image unavailable');
  const type = match[1].toLowerCase() === 'jpg' ? 'image/jpeg' : 'image/' + match[1].toLowerCase();
  const image = Buffer.from(match[2], 'base64');
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Length', image.length);
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(image);
}
