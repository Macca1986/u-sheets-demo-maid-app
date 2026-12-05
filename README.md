# Uber Sheets staff sandbox

Mobile staff app for the linen lifecycle. This build is a **sandbox**. It is not connected to the Uber Sheets dashboard. Stock changes stay in this browser until the sandbox is reset.

Phase 0 gap analysis: `docs/INTEGRATION_GAP_ANALYSIS.md`.

## Try it

```bash
npm install
npm test
npm run dev
```

Open http://localhost:5173 and sign in as a sandbox role. A dispatcher reserves `SET-00287` before a packer puts it in `BAG-0002`. The maid then installs and collects as two separate outcomes. A returned bag does not count the pieces inside it.

The public prototype, once this branch is published, is https://macca1986.github.io/u-sheets-demo-maid-app/
