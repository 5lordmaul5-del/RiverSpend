const ALLOWED_SOURCE_TYPES = new Set(['official_blog', 'release_notes', 'public_press', 'public_docs']);

export function validateInnovationFinding(input = {}) {
  const title = String(input.title || '').trim();
  const summary = String(input.summary || '').trim();
  let url;
  try { url = new URL(String(input.sourceUrl || '')); } catch { return { valid: false, reason: 'invalid_source_url' }; }
  if (!['https:', 'http:'].includes(url.protocol)) return { valid: false, reason: 'unsupported_protocol' };
  if (!title || title.length > 180 || !summary || summary.length > 1600) {
    return { valid: false, reason: 'invalid_text' };
  }
  return {
    valid: true,
    finding: {
      title, summary, source_url: url.toString(),
      status: 'pending_review',
      originality_notes: String(input.originalityNotes || '').slice(0, 1600)
    }
  };
}

export function isAllowedInnovationSource(sourceType) {
  return ALLOWED_SOURCE_TYPES.has(sourceType);
}
