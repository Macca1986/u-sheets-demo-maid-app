# Uber Sheets staff sandbox

Mobile staff app for scanning linen tags. This build is a **sandbox**. It is not connected to the Uber Sheets dashboard, and a scan does not move inventory.

Phase 0 gap analysis: `docs/INTEGRATION_GAP_ANALYSIS.md`.

## Try it

```bash
npm install
npm test
npm run dev
```

Open http://localhost:5173, sign in as a sandbox role, and identify a code from the Codes tab. Tags look like `US1:SET:SET-00287`.

The public prototype, once this branch is published, is https://macca1986.github.io/u-sheets-demo-maid-app/
