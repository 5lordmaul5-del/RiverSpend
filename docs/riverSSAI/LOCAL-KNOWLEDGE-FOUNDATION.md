# RiverSSAI Local Knowledge Foundation v0.1

This migration defines the storage contract for a provenance-aware local knowledge library. It is storage only; ingestion, indexing, retrieval and embedding services are not yet implemented.

## Records
- Sources: title, author/publisher, canonical URL, publication date, license, access date, content hash, trust notes.
- Chunks: source-linked excerpt units with stable ordinal, text, hash and metadata.
- Provenance and licensing must be preserved; content is not assumed to be verified merely because it was ingested.
- Users must not ingest copyrighted material in ways that violate applicable rights or access restrictions.

## Next integration
Implement safe importer, text extraction, deduplication, lexical retrieval, relevance scoring, citations, and evaluation. Keep retrieval and model execution local where possible.
