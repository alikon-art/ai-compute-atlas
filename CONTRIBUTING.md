# Contributing

Corrections to the hardware data are the most useful contribution.

## Fixing or adding a figure

1. Edit the vendor's file: `data/nvidia.json`, `data/amd.json`, `data/intel.json` or `data/apple.json`.
2. Put the source link in the product's `sources`. Prefer the vendor's own whitepaper, datasheet or spec page.
3. Set `confidence` to match the source:
   - `official`: copied from the vendor's own tables.
   - `derived`: computed as per-unit rate × units × clock.
   - `measured`: a benchmark result.
   - `estimate`: none of the above.
4. If the vendor hasn't published a rate, set its status to `unknown` instead of guessing.
5. Run `npm run data`. It must pass before you open a pull request.

Values are dense peaks, using the accumulate types listed under Conventions in the README. A 2:4 sparse figure belongs in `sparsity_2x`, not in the value itself.

## Code changes

Run `npm run build` before you open a pull request. It validates the data, type-checks and bundles the site.
