# Uber Sheets staff sandbox

Mobile staff app for the linen lifecycle. This build is a **sandbox**. It is not connected to the Uber Sheets dashboard. Stock changes stay in this browser until the sandbox is reset.

Phase 0 gap analysis: `docs/INTEGRATION_GAP_ANALYSIS.md`.

## Try it

```bash
npm install
npm test
npm run dev
```

Open http://localhost:5173 and sign in as Warehouse, Driver, or Maid. Warehouse reserves `SET-00287` and packs it in `BAG-0002`. The driver scans that bag onto the van. The maid scans the bag, marks the fresh set delivered, and puts the old set back in the same bag. A returned bag does not count the pieces inside it.

The public prototype, once this branch is published, is https://macca1986.github.io/u-sheets-demo-maid-app/
