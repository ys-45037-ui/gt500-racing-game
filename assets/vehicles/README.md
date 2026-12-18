# Bundled GT500 vehicle models

Place `gt500-standard-bodies.zip` in this directory. The ZIP must contain these three files at its root (no nested folder):

- `honda.glb`
- `toyota.glb`
- `nissan.glb`

`server.mjs` serves these models through `/api/vehicle-models/{maker}` and Brotli-compresses them on first request. This works with Render Free and does not require a persistent disk.
