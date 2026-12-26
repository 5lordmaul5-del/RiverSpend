# RiverVideo Compress — implementation contract

## Goal

Provide one shared compression service for ScrollChat and SpaceSignals. The first implementation is server-side on the RiverCloud host because a browser-only transcoder is not dependable across Android devices, large source files, memory limits, and browser codec support.

## User flow

1. The user selects a video and chooses Originale, Alta qualità, Bilanciato, or Risparmio dati.
2. The app uploads the original with the existing multipart/resume flow.
3. RiverCloud creates a private compression job and returns a job ID.
4. A worker transcodes the object and publishes a new private object only after FFmpeg exits successfully and the output passes validation.
5. The app polls job status and attaches the compressed object to the post/message. The original is retained until the user explicitly removes it or a retention policy is configured.
6. If compression fails, the original remains available and can still be sent.

## Initial profiles

These are targets, not guaranteed exact output sizes. The worker must derive bitrate from duration and cap the target video bitrate to avoid producing a file larger than the requested budget.

- `high`: target 500 MiB, H.264, AAC, preserve source dimensions up to 1080p.
- `balanced`: target 250 MiB, H.264, AAC, scale down only when needed.
- `data_saver`: target 50 MiB, H.264, AAC, 720p maximum; show a quality warning.
- `original`: no transcoding.

The worker must calculate a safe video bitrate from duration, subtract audio bitrate and container overhead, and reject impossible targets for very long videos rather than silently creating unusable output. A later HEVC/AV1 profile may be added only after compatibility tests on Android and desktop.

## Performance and safety requirements

- Do not transcode in a Vercel serverless function.
- Run FFmpeg in a dedicated RiverCloud worker container with bounded CPU, memory, temporary disk, concurrency, and job timeout.
- Use private object keys scoped to the authenticated owner. Never accept arbitrary input URLs or filesystem paths from clients.
- Validate the source object with HEAD, allow only supported video MIME types, and use generated temporary paths.
- Keep source and output private. Sign playback URLs only after the existing application authorization check.
- Write output to a temporary object key and atomically mark the job complete only after FFmpeg success and output validation.
- Never delete the original automatically on a failed job. Preserve the original by default.
- Clean temporary files in all exit paths. Add abandoned-job cleanup and multipart lifecycle rules before production.
- Expose job states: queued, processing, ready, failed; include progress and a human-readable error without leaking secrets or server paths.
- Cancellation must stop the worker and clean temporary artifacts safely.
- Do not claim compression or upload readiness until a real Android test measures duration, output size, playback, and recovery after interruption.

## Important product limitation

With the current web app, server-side compression starts only after the source upload completes. It reduces stored and delivered size, but does not reduce the initial upload time. To reduce upload time too, a reliable native Android encoder or a proven browser-side transcoder must be evaluated separately; do not make a large FFmpeg-WASM bundle mandatory on low-memory phones.

## Release gate

No production rollout until the RiverCloud host and persistent storage exist, FFmpeg worker limits are configured, authentication and ownership tests pass, and real-device tests cover 1 GiB source files plus the 500/250/50 MiB profiles.
