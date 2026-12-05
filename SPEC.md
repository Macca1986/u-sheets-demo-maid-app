# Uber Sheets — Staff Scanning & Inventory Web App

**File:** `SPEC.md`  
**Version:** 1.0 — Coding-agent implementation specification  
**Date:** 2026-12-05  
**Status:** Proposed build specification; existing backend capabilities to be verified  
**Product:** Uber Sheets (`ubersheets.ae`) — Dubai pilot

> **Directive to coding agent:** Build a production-minded, **mobile-first staff web application** for scanning and tracking Uber Sheets linen inventory through its complete service lifecycle. The staff app must **integrate with the existing Uber Sheets backend/dashboard** wherever possible. Do not silently build a parallel production inventory system, replace existing customer subscriptions, or presume undocumented backend APIs. Start with the repository/dashboard assessment described in Phase 0. Where backend integration is unavailable, implement a clearly isolated adapter with mock data and document the required server-side changes. This document is the target operating contract, not evidence that the existing system already supports every operation.

---

## 1. Objectives and operating context

### 1.1 Product objective

Provide a fast, reliable interface for **maids, drivers, and outsourced warehouse/laundry staff** to perform assigned work and scan physical QR codes using the **rear camera of an ordinary smartphone**. Staff actions must cause validated, auditable inventory and service-visit updates in the existing Uber Sheets backend. Minimise typing and decisions for frontline employees.

### 1.2 Agreed business model (requirements, not suggestions)

- Pilot in **Dubai, UAE**, with room for growth.
- Customers subscribe to recurring, in-home linen changes; a service team normally consists of **one driver + one maid**.
- Many customers are **not present**; controlled access instructions may be provided in advance.
- Normal visit = **deliver and install clean linen + collect the previously installed dirty linen**. First visit is delivery only; last visit after cancellation is collection only.
- Customer-selectable weekly three-hour windows: **09:00–12:00, 12:00–15:00, 15:00–18:00**, Dubai time (`Asia/Dubai`).
- Warehouse and commercial laundry are at the **same outsourced site** at launch; the app must support that partner's employees without granting them unnecessary customer information.
- Every linen item (fitted sheet, flat sheet, duvet cover, pillowcase, etc.) has a **permanent unique QR identity**.
- Clean, quality-approved items are scanned into a **digital briefcase / set**. The ready set is bundled in protective wrapping with a **temporary SET QR**.
- **Ready sets are stored without reusable transport bags.** A set is reserved for a customer visit **before** a clean available bag is assigned.
- Each physical reusable transport bag has its **own permanent BAG QR**, independent of any set.
- At delivery, staff confirm that the fresh set is installed. **The set remains assigned to the customer even when its transport bag leaves.** The same bag can then carry the customer's *previous* dirty set back, in a suitable dirty-linen liner / compartment; **no reusable transport bag remains at the home**.
- QR scan checkpoints: **individual items at clean set assembly and dirty intake/reconciliation; SET + BAG at bag allocation; BAG at vehicle loading, customer delivery/collection, and warehouse return**. Handle bag sanitisation before clean reuse.
- Do not infer the physical presence of every item from a container scan. The location of items with a customer is **inferred from a confirmed service event**; returned item identities are **physically verified during dirty reconciliation**.

### 1.3 Outcomes

1. Every item has a known ID, condition and last **verified or inferred** custody/location.
2. Every active ready/installed/returning digital set has traceable item membership and event history.
3. Bags can be reassigned from outbound clean sets to inbound expected dirty sets without altering either set's identity.
4. Frontline staff can complete normal tasks in as few taps/scans as practical.
5. The dashboard can see current position, expected versus received stock, exceptions, and which employee/team performed each transition.

### 1.4 Out of scope for this app's MVP

- Rebuilding the consumer subscription app, payments, marketing pages, or billing.
- Building an independent route-optimisation engine. The staff app **consumes** daily route and assignment data from the dashboard. Google Route Optimization API integration belongs server-side and may be implemented in a parallel workstream.
- Native iOS/Android applications, RFID-reader integrations, automatic fabric recognition, computer vision item counting, or continuous live GPS tracking.
- Purchasing hardware or designing physical QR tag manufacturing. Support printable/exportable codes; physical tag material durability is separately validated.
- Customer-facing photo proof by default. If added later, require explicit retention/privacy decisions.

---

## 2. First task: audit the existing application

The developer demo describes existing modules for **Categories, Products, Packages, Briefcases, Customers, Subscriptions, Deliveries, Daily Deliveries, Collections, and Daily Collections**. The demo also describes a workflow in which briefcases may be built from the delivery screen and statuses manually updated after the driver's return. **That behaviour is not the final agreed operating model.**

Before altering production code, document:

| Area to inspect | Required finding |
|---|---|
| Repositories & stack | Frameworks, build, deployment, tests, environments, source ownership |
| Auth | Existing staff accounts, roles, login/session implementation |
| Data model | IDs and relationships for individual products, categories, packages, briefcases, bags, customers, deliveries, collections |
| Current QR | QR format, generator, printed codes, uniqueness, ability to reprint and resolve IDs |
| Inventory states | Existing status values and where transitions occur |
| APIs | OpenAPI docs/endpoints, authentication, webhooks, web socket/polling support |
| Dashboard | Manual workflows that need scan-driven equivalents; required back-office views |
| Source of truth | Which service/DB owns inventory and subscription state |
| Operations | Laundry partner access and how teams/vehicles/visits are currently assigned |
| Hosting | HTTPS, subdomain strategy, secrets, environments, logging, backups |

**Deliver `docs/INTEGRATION_GAP_ANALYSIS.md` before major implementation:** map each requirement below to **Reuse / Extend / New / Blocked**, show the existing endpoint/table (if any), migration impact, and open decisions. Do not generate IDs that collide with the current system. Preserve existing subscriber and inventory history through migrations.

**Suggested deployment:** a private HTTPS staff app such as `staff.ubersheets.ae` or an authenticated `/staff` route, subject to the existing hosting architecture. The URL is a suggestion, not an asserted deployed endpoint.

---

## 3. User roles, permissions and device contexts

Implement **server-enforced RBAC**; hiding a button does not authorise an action. A user may have multiple permissions but must have a clear active work context.

| Role | Primary mobile screen | Permitted work (MVP) | Restricted from |
|---|---|---|---|
| **Maid** | My visits / Current visit | View assigned visit, scoped access notes, scan arrival BAG, confirm clean linen installed, confirm previous set collected, flag on-site problems | Assign stock to unrelated customers; adjust global inventory; change package definitions |
| **Driver** | My route / Loading & returns | View assigned stops, scan BAGs onto vehicle, verify route manifest, record arrival, assist bag exchange, record bags returned at site if authorised | Edit item membership, mark all items clean, create inventory |
| **Warehouse packer** | Ready stock / Assemble / Bag packing | Scan individual ITEM QRs into new SET; scan SET + BAG for assigned order; confirm storage and bag loading; resolve ordinary scan mistakes before completion | Edit customer subscriptions or billing |
| **Warehouse receiver** | Incoming bags / Reconcile | Scan returned BAGs, create/check return-intake session, scan ITEM QRs against expected set, record discrepancies, route items into laundry | Mark unscanned items as actually returned |
| **Laundry / QC staff** | Batches / QC / Bag sanitising | Assign reconciled items to batch, approve clean release or quarantine, sanitise/release bag, flag damaged items | Access customer contact/address/access instructions |
| **Dispatcher / operations admin** | Dashboard / Exceptions | View all visits, assign teams, replan, resolve documented exceptions, inspect audit history, override via reasoned supervisor workflow | Circumvent audit logging or hard-delete events |

**Roles at launch:** multiple warehouse permissions can be held by the same outsourced employee. Don't force distinct physical employees for packing, receiving, and QC. The outsourced partner should see only its own site and relevant shipment references.

**Driver–maid team:** a single visit is assigned to a team containing one driver and one maid. Both can see the same visit, but there must be **independently recorded outcomes** for installation and collection. Do **not** require both staff to have a separate device or both to scan the same code unless configured by operations. Default: the maid confirms service work; the driver scans transport/loading/returns. Assign accountability per action.

**Access policy:** show property access instructions only to users assigned to that visit and only within a configurable time window; redact from notifications, logs and analytics. Avoid storing door codes locally for offline use unless specifically approved and encrypted.

---

## 4. Core identities — never collapse these

| Entity | Example ID | Physical QR? | Meaning |
|---|---|---|---|
| **ITEM** | `ITM-004812` | Yes, permanently sewn onto linen | One physical pillowcase/sheet/cover, surviving repeat laundry cycles |
| **SET** (digital briefcase) | `SET-00287` | Yes, temporary QR on clean wrap | One *specific assembly of items*; tracks package type, exact membership and lifecycle |
| **BAG** | `BAG-0014` | Yes, permanent durable tag/patch | One reusable physical carrier; may change cargo at the customer |
| **VISIT** | `VIS-2026-000123` | No required QR | Service appointment; has customer, team, expected delivery set(s) and collection set(s) |
| **RETURN INTAKE** | `RET-000123` | No required QR | Expected vs actually scanned dirty items from a collected set |
| **LAUNDRY BATCH** | `WASH-00231` | Optional batch label | Traceable cleaning group and QC release, if supported by partner process |

**Critical invariants:**

- ITEM QR is stable for the item's usable life; one ITEM cannot belong to two active SETs.
- SET represents a single **assembly cycle** and has an immutable membership snapshot after Ready. If disassembled, close/retire that SET record and create a new SET for the next grouping; don't rewrite historical membership.
- SET can be Ready in clean storage without a BAG and without a customer assignment.
- A BAG has at most one active cargo assignment in the pilot (one SET per BAG). Multi-bed visits may involve multiple BAGs; design data structures accordingly.
- A BAG is assigned only after SET-to-VISIT reservation, and only if `empty + sanitised + available`.
- BAG↔SET associations are **time-bounded events**, not permanent foreign keys.
- When fresh SET-B is installed, customer has SET-B; BAG now **can** be linked to the **expected dirty return** of old SET-A after a distinct collection confirmation.
- Scanning BAG at warehouse return proves the BAG arrived; it **does not** prove its expected ITEMs are in it.
- Item custody must indicate **verified** (physically scanned) vs **inferred** (contained in verified set or visit confirmation), and the last verification timestamp.
- No QR code encodes customer personal data, property access instructions, subscription details or authentication secrets.

### 4.1 Suggested QR payload

Use existing registered QR formats if possible; otherwise introduce a typed, versioned opaque payload such as:

```text
US1:ITEM:ITM-004812
US1:SET:SET-00287
US1:BAG:BAG-0014
```

The scanner must normalise/validate QR text, distinguish expected entity type, and resolve it through the server. **QR data are identifiers, not authorisation.** Optionally include checksum/check digit to detect transcription errors. Never trust a client-supplied status or membership without backend validation. Support legacy format mapping and replacement of a physically damaged label without replacing the permanent item identity.

---

## 5. End-to-end lifecycle: required workflows

### Lifecycle overview

```mermaid
flowchart TD
  A[1. Clean QC-approved ITEMs] --> B[2. Assemble SET: scan each ITEM]
  B --> C[3. Label and store READY SET; no BAG]
  C --> D[4. Reserve SET for a customer VISIT]
  D --> E[5. Scan SET + clean BAG; link for dispatch]
  E --> F[6. Scan BAG onto assigned vehicle]
  F --> G[7. Visit: confirm fresh SET installed]
  G --> H{Previous customer SET to collect?}
  H -- Yes --> I[Scan BAG / confirm dirty SET collected into same BAG]
  H -- No / first visit --> J[Empty BAG returns]
  I --> K[8. Scan BAG at warehouse / laundry]
  J --> L[Sanitise empty BAG for reuse]
  K --> M[9. Scan actual dirty ITEMs; reconcile to expected SET]
  M --> N[10. Wash tracked batch and perform QC]
  N --> A
  K --> L
```

### 5.1 Step 1 — clean item availability / QC

**Actor:** Warehouse/laundry QC.  
**UI:** `Clean stock`, `Release batch`, `Quarantine`.  
**Staff action:** Inspect clean linen and mark approved items available; mark damaged/stained/unusable items quarantined or retired. No routine extra ITEM scan when clean release is reliably traceable through the laundry batch (see §8.4).  
**Backend:** Item condition `clean_approved`, availability `available`, custody `warehouse_laundry_site`. Keep batch/QC audit. Block quarantined or missing items from assembly.

### 5.2 Step 2 — assemble ready SET (ITEM scans)

**Actor:** Warehouse packer.  
**UI:** `Create briefcase` → choose package template (king, queen etc.) → large `Scan next item` button, camera viewfinder, progress by item category, success/error sound + haptic where supported.  
**Staff action:** Scan each ITEM as it is placed into the clean bundle. Attach a temporary SET QR to removable protective wrapping.  
**Backend:** Validate size, category, item availability, QC status, and duplicate assignment after each scan. On final `Complete set`, atomically create SET membership snapshot and transition SET to `ready_unallocated`. Store optional shelf/bin location.  
**Default example:** A king set can have one fitted sheet, one flat sheet, one duvet cover and four pillowcases (**seven pieces**); package templates must be configurable rather than hardcoded.

**Prevent:** wrong-size items, scans of a BAG at an ITEM prompt, duplicates, quarantined items, item already in active SET, and incomplete packages. A packer may remove a mistaken scan **before** the SET is finalised; after finalisation require a logged `unpack/void set` workflow.

### 5.3 Step 3 — clean SET storage

**Actor:** Warehouse packer.  
**UI:** Ready stock list with package type, age, SET ID, location.  
**Staff action:** Store wrapped and QR-labelled SET in clean storage **without** a reusable BAG.  
**Backend:** Status `ready_unallocated`; there is **no** bag or visit link. Optional shelf location and stock age; show count by package type. No scan needed if the set is already finalised and location captured.

### 5.4 Step 4 — reserve SET for visit (no physical scan)

**Actor:** Dispatcher or allocation service in existing dashboard.  
**UI:** Warehouse sees `Packing queue` and the specific reserved SET ID + customer visit reference (minimal personal info).  
**Backend:** Match package and stock availability, reserve one ready SET for one VISIT, atomically prevent double reservation. Transition `ready_unallocated → reserved_for_visit`. Record who/what allocated it. Customer cancellation before physical packing can release reservation with clear audit; later cancellation goes through reverse-dispatch workflow.

### 5.5 Step 5 — assign transport BAG (SET + BAG scans)

**Actor:** Warehouse packer.  
**UI:** `Prepare dispatch` → expected `Scan SET` → expected `Scan BAG` → visual cross-check → `Confirm packed`.  
**Staff action:** Retrieve customer-reserved wrapped set, scan **SET QR**, place it into an available, clean, sanitised bag, then scan **BAG QR**.  
**Backend:** Validate SET assigned to this visit, BAG available/sanitised, and no active BAG cargo. Create `bag_cargo` association `{bagId, setId, visitId, cargoType:'clean'}` with start timestamp; mark `packed_clean`.  
**Block:** wrong set, expired reservation, duplicate bag, bag carrying dirty stock, bag sanitisation missing, QR already linked to another visit. Never simply overwrite a prior bag association.

### 5.6 Step 6 — vehicle loading (BAG scans)

**Actor:** Driver, optionally assisted by packer.  
**UI:** `My route` → `Load vehicle` checklist, sorted by stops/package, with `x/y bags loaded`, missing/unexpected indicator.  
**Staff action:** Scan every BAG as it is **physically put into** the assigned vehicle.  
**Backend:** Verify BAG is expected for the team's route/vehicle; record loaded timestamp, actor, vehicle and manifest; transition custody `vehicle_outbound`. Block or require supervisor override for wrong/unexpected BAG. Do not permit `Depart` while manifest incomplete without explicit exception.

### 5.7 Step 7 — customer service visit (two independent outcomes)

**Actors:** Maid (service completion), driver (transport/arrival).  
**UI:** `Today's visits` → stop detail → `Arrived` / `Install fresh set` / `Collect previous set` / `Complete visit`; scan BAG where prompted. Show appointment window and minimal approved access instructions. Typical absent-customer workflow requires **no customer signature**.

**Delivery sequence:**

1. Staff arrive at assigned property and open the correct VISIT.
2. Scan outgoing BAG QR or select its already verified loaded record and **rescan at destination** per standard workflow; verify it contains the expected clean SET-B for this VISIT.
3. Maid removes SET-B, installs it on the bed(s) and selects **`Fresh linen installed`**. This confirmation (not mere arrival/scan) makes SET-B and its member ITEMs `with_customer` (inferred from completed installation).
4. The bag is now physically empty; retain the bag ID within the visit context.
5. If customer has prior installed SET-A, staff remove previous linen, place it in the **same bag using a dirty-linen liner**, scan BAG QR and select **`Previous linen collected`**. System links BAG to **expected return of SET-A** and records the collected SET as `return_in_transit_unverified`.
6. If no previous SET (first visit), bag leaves empty and will be processed for reuse.
7. Complete visit with **separate delivery and collection outcomes**, timestamps, attributed employee/team, and exceptions as applicable. Never mark either outcome successful simply because the other succeeded.

**Visit example:**

```text
Before Week 2 service:
Customer: Sarah  | Installed: SET-A
Vehicle: BAG-02 carrying clean SET-B (7 verified items)

After delivery confirmation:
Customer: Sarah  | Installed: SET-B (7 constituent ITEMs inferred with Sarah)
BAG-02: physically empty, still at visit

After dirty pickup confirmation:
Customer: Sarah  | Installed: SET-B
BAG-02: carrying EXPECTED dirty return SET-A
SET-A: collected; individual return not yet verified
```

**Multiple beds:** VISIT contains one or more service lines; each line has its own new SET and expected old SET. Support independent outcomes. Simplify pilot as **one active SET per transport BAG**, potentially multiple BAGs per visit.

### 5.8 Step 8 — warehouse return (BAG scans)

**Actor:** Driver / warehouse receiver.  
**UI:** `Receive returned bags` → scan BAG → show outgoing visit and **current expected** return cargo, not merely the original outgoing set.  
**Staff action:** Scan BAG upon return to outsourced warehouse/laundry. Move empty bags directly to cleaning/sanitisation; dirty bags to item reconciliation.  
**Backend:** Mark physical arrival and custody. For a dirty bag, open/locate RETURN INTAKE with expected SET-A and expected ITEM IDs. Mark `received_bag`, **not** `all_items_received`. Identify unexpected/missing bags against return manifest.

### 5.9 Step 9 — dirty linen reconciliation (ITEM scans)

**Actor:** Warehouse receiver / outsourced laundry intake.  
**UI:** Scan BAG to open `Reconcile return`; show **expected item count and categories**; scan each ITEM; live counts and `missing`, `extra`, `unexpected customer`, `damaged` flags; explicit `Finish reconciliation` button.  
**Staff action:** Open **one customer's bag at a time** and scan each dirty linen ITEM **before mixing with other customer laundry**. Record any damage or missing piece.  
**Backend:** Compare **actual scanned ITEM IDs** with expected historic SET-A membership; update actually scanned items to `dirty_at_laundry` (verified); mark expected-but-unscanned items `missing_pending_investigation` with last known custody; log unexpected items separately; close SET only when reconciled or exception-resolved.  
**Non-negotiable:** scanning the BAG does **not** assume all expected items were returned.

Allow damaged items to continue through an appropriate `quarantine/assess` process without erasing where they were last confirmed. Staff cannot silently change expected set membership to make mismatches disappear.

### 5.10 Step 10 — laundry, QC, repacking

**Actor:** Outsourced laundry + QC + warehouse packer.  
**UI:** `Laundry batches`, `QC review`, `Release clean`, `Sanitise bag`; create new ready SET from clean released items through Step 2.

- Dirty ITEMs enter an identified LAUNDRY BATCH or an equivalent traceable laundry intake group; the partner records batch start/completion and QC result.
- After washing/ironing, approved items become `clean_available`; stains/damage become `quarantined` or `retired`.
- **If item membership cannot be reliably maintained through laundering**, require an additional per-ITEM **clean receipt/QC scan** before release, rather than inventing certainty. This must be configured during pilot validation with the outsourced laundry.
- BAGs that transported dirty linen are sanitised and inspected before `empty_available` for clean packing. Default workflow records sanitisation with BAG scan + confirmation.
- Once ITEMs are clean and available, a **new SET** is created using the standard clean assembly ITEM scans. Do not reuse the old completed SET ID for a different composition.

---

## 6. Mandatory exception flows

| Case | Expected UI and server behaviour |
|---|---|
| **First appointment** | Clean SET delivered and confirmed; no expected dirty return; BAG returns empty and is checked/sanitised |
| **Final appointment** | No new clean SET; issue an empty, clean-eligible collection BAG assigned to the old installed SET; scan collection and process usual dirty return |
| No access / customer absent with inaccessible premises | Mark `failed_no_access`; no installation/collection success; retain original set and BAG custody for returned-to-warehouse or rescheduling flow |
| Customer absent but access authorised | Staff follow controlled access instructions, complete visit without signature; record who attended and when |
| Delivery success, dirty collection failure | New SET `with_customer`; old SET remains `with_customer` or `collection_exception` as appropriate; BAG returns empty; alert operations; never record old set as collected |
| Collection success, delivery fails | Old SET enters expected return; new SET remains uninstalled and must return to clean custody; record independent outcomes and notify dispatch |
| Missing item at dirty intake | Create exception tied to SET, expected ITEM, customer, visit, BAG, last verified custody; receive and process items actually scanned |
| Unexpected or duplicate ITEM scan | Error banner + reason; do not overwrite item ownership; supervisor correction path |
| Item dirty, stained, damaged or tag unreadable | Record defect and quarantine; controlled manual ID lookup only if permitted; label replacement with permanent history |
| Wrong BAG / occupied BAG / not sanitised | Block packing and show corrective instructions |
| Wrong vehicle or visit | Refuse loading/delivery confirmation and show expected assignment without revealing unrelated customer data |
| SET scanned twice at packing/loading | Debounce locally and idempotently ignore duplicate server mutations; show already recorded state |
| Visit rescheduled, cancelled or skipped | Release inventory only if physically reconciled; do not change custody blindly |
| BAG or device lost | Supervisor marks asset `missing/investigation`; preserve last events; revoke device sessions if appropriate |
| Network loss | Explicit offline/unsynced UX, queue only operations safe to replay; authoritative server revalidates each event at sync (see §9) |
| Two employees try to assign same BAG/ITEM | Backend atomic validation ensures one succeeds; other receives a clear conflict/error and refresh guidance |

**Supervisor correction:** Provide auditable `reverse/correct` operations that append compensating events and require a reason. Do not permit direct destructive edits to historical scan events.

---

## 7. App UX / information architecture

### 7.1 Design requirements

- Mobile-first, responsive down to **320 px** width; touch targets at least ~44×44 CSS px where feasible; desktop/tablet usability for warehouse.
- Clear Uber Sheets branding: navy, white, teal; high contrast and large status text. Prioritise operational readability over decorative graphics.
- Employee work is **task-led**, not free-form inventory exploration. Default home screen = **next required action**.
- Camera scanning requires **one tap to launch**, visible target frame, auto-detect, haptic/beep/visual success and automatic advancement to next expected scan.
- Show a clear **scan target**: `Scan ITEM 3 of 7`, `Scan reserved SET`, `Scan clean BAG`, `Scan return BAG`.
- Important actions display structured confirmation (`SET-00287 • King • 7 items • Visit #...`). Do not require confirmation after each successful item scan if server validates it immediately.
- Distinct states: `pending`, `scanning`, `validating`, `saved`, `offline queued`, `rejected`, `needs review`.
- Use client-friendly error messages with next actions: `This bag has not been sanitised. Choose another clean bag.`
- Manual ID entry is a fallback with permission restrictions, reason capture and audit; photo upload or QR-from-gallery can be optional.
- Loading camera does not record/upload video; decode QR locally and send only identifier + task context.
- Handle browser back/refresh, camera permission denial, switching apps, low light, slow focus and automatic camera stream shutdown.
- Accessible labels/semantics and a text alternative to sounds/colours; optionally bilingual English/Arabic-ready, English MVP.

### 7.2 Recommended routes/screens

| Screen / route (illustrative) | Audience | Core functionality |
|---|---|---|
| `/login` | All | Existing-compatible secure login + recovery |
| `/home` | All | Work queue, role-specific tasks, sync/error notices |
| `/visits` | Maid/driver | Today, upcoming, time window, current status, assignment |
| `/visits/:id` | Maid/driver | Access notes, BAG scan, install/collect separately, exceptions |
| `/route` | Driver | Assigned stop order, navigation deep-link, load progress, stop list |
| `/loading` | Driver/packer | Scan outbound BAGs against manifest |
| `/sets/new` | Packer | Choose package, item scan progress, finalise SET/print label |
| `/stock/ready` | Packer | Available SETs, allocations, shelf positions |
| `/packing` | Packer | Reserved SET → scan SET → scan BAG; dispatch queue |
| `/returns` | Receiver | Scan returned BAGs, classify clean empty / dirty return |
| `/returns/:id/reconcile` | Receiver | Scan ITEMs; shortages/extras and defect reasons |
| `/laundry` | Laundry/QC | Batch status, QC release, quarantine, bag sanitisation |
| `/exceptions` | Manager/authorised staff | Review and correct disputes with reasons |
| `/scan-history` | Limited authorised roles | Filterable audit trail and recent scan results |

**Screen access is permission based.** Route paths are illustrative and can adapt to current code conventions.

### 7.3 Example normal mobile visit UX

```text
MY ROUTE            Tue 15 Dec             Team: Driver 4 + Maid 2
Stop 3 of 8          12:00–15:00            Visit VIS-123
Customer label: Sarah / King x1
[Open navigation] [View authorised entry notes]

[ SCAN ARRIVAL BAG ]           expected BAG-014 / SET-287
[ CONFIRM FRESH SET INSTALLED ]  (enabled after correct BAG scan)
[ SCAN BAG FOR DIRTY PICKUP ]   expected return SET-261
[ CONFIRM PREVIOUS SET COLLECTED ]
[ COMPLETE VISIT ]

Delivery: SUCCESS • Collection: SUCCESS • Saved: ONLINE
```

No customer signature is required for the standard unattended appointment.

---

## 8. Backend data contract and state machines

### 8.1 Source-of-truth architecture

**Target:** staff web client → authenticated backend API → existing domain services/database → dashboard. The frontend must **not** write direct client-side database mutations or issue unauthorised status changes. Use an integration service/adapter if the dashboard has no suitable API. Avoid duplicating active inventory in a separate database unless the existing vendor explicitly agrees an authoritative ownership/migration plan.

Suggested logical entities (map to existing tables before creating new ones):

| Entity | Required core fields |
|---|---|
| `staff_user` | id, role/permissions, active status, partner site, team memberships |
| `service_team` | id, driver user, maid user, assigned vehicle |
| `vehicle` | id, identifier, capacity, active |
| `service_visit` | id, subscription/customer references, site/address reference, window start/end, timezone, team, planned/actual status |
| `visit_line` | id, visit_id, package_type, outbound_set_id, expected_return_set_id, delivery_outcome, collection_outcome |
| `inventory_item` | id, type, size, condition, availability, custody, last_verified_at, last_inferred_at, current_set_id nullable |
| `digital_set` | id, package template/version, membership snapshot, status, shelf, reserved_visit_id nullable, installed_customer reference nullable |
| `transport_bag` | id, sanitisation status, availability, current custody/location, version |
| `bag_cargo_assignment` | id, bag_id, cargo_type `clean_set`/`expected_dirty_return`/`empty`, set_id nullable, visit_id, start/end timestamps |
| `route_manifest` | id, day, team/vehicle, ordered visit IDs, expected bag IDs, loaded bag IDs, status |
| `return_intake` | id, bag_id, expected_set_id, expected IDs, actual scanned IDs, exception IDs, status |
| `laundry_batch` | id, participating item IDs or receipt groups, started/completed timestamps, QC result, operator |
| `inventory_event` | id, event_type, entity IDs, employee, team, visit, site, timestamp, offline metadata, idempotency_key, before/after states, reason |
| `exception_case` | id, type, severity, affected entities, assigned reviewer, status, resolution, event history |

Use a relational model (or compatible existing store) with foreign-key-equivalent integrity, uniqueness constraints, audit history, and indexes on `qr/id`, `set_id`, `bag_id`, `visit_id`, `status`, `site_id`.

### 8.2 Suggested independent statuses

**ITEM:** `clean_available`, `packed_in_set`, `in_transit_clean`, `with_customer_inferred`, `expected_dirty_return`, `dirty_received_verified`, `in_laundry`, `clean_qc_pending`, `quarantined`, `missing_pending_investigation`, `retired`.

**SET:** `assembling`, `ready_unallocated`, `reserved_for_visit`, `packed_in_bag`, `loaded`, `at_visit`, `installed_at_customer`, `collection_expected`, `dirty_collected_unverified`, `bag_returned`, `reconciling`, `closed`, `exception`, `voided`.

**BAG:** `empty_available_sanitised`, `packed_clean`, `loaded_outbound`, `at_visit`, `carrying_dirty_expected`, `returning_empty`, `received_dirty`, `received_empty`, `sanitisation_required`, `quarantined`, `missing`.

**VISIT:** `scheduled`, `assigned`, `in_progress`, `completed`, `partially_completed`, `failed`, `cancelled`, `rescheduled` **plus separate** `delivery_status` and `collection_status` per visit line.

Treat this status list as a **logical specification**. The coding agent must map or migrate from the actual backend's statuses and avoid duplicating contradictory state fields. Consider derived statuses from authoritative events.

### 8.3 Server-side transaction rules

1. Reserve SET: transaction checks Ready and package match; allocates exclusively to VISIT.
2. BAG assignment: transaction locks/checks BAG available and SET reserved; creates association; increments entity versions.
3. Load BAG: validates correct route/vehicle and current `packed_clean`; records one load event.
4. Install SET: validates visit, scanned correct BAG, actor/team and pending delivery; sets *new* SET installed for relevant bed/service line; does **not** silently collect old SET.
5. Collect prior SET: validates expected old SET for that line; records new BAG cargo assignment **after** confirming installation or an authorised collection-only flow. Prior clean BAG association is ended; history retained.
6. Receive BAG: records BAG arrival; if dirty, creates intake against expected old SET. No blanket item receipt.
7. Reconcile ITEM: validates QR, checks if ITEM expected/already scanned/assigned elsewhere, records actual receipt and exceptions in return-intake transaction.
8. Laundry/QC release: changes only positively identified item IDs; prevents release of quarantined/unaccounted-for items.
9. BAG sanitisation: explicit BAG sanitisation confirmation before clean reassignment.
10. **Every state mutation** must be atomic, authenticated, permission-checked, idempotent and appended to an event/audit log.

For conflicting concurrent updates, use row locking or optimistic concurrency `version`/`ETag` plus conflict responses. Never trust the mobile clock for event ordering; store both device observed time and server received time.

### 8.4 Laundry tracking caveat

There is no physical way to guarantee a particular item emerged from a mixed laundry batch unless a **traceability process** exists. Choose **one**, after partner validation:

- **Preferred if operationally proven:** Batch-in and batch-out custody controlled, with all ITEM IDs known at intake; QC release of a validated batch applies to its members, and exceptions are scanned.
- **Fallback:** additional ITEM scans at *clean-laundry return/QC*, followed by scans when assembling a new SET. This adds work but preserves verified inventory.

Do **not** mark missing or unverified pieces clean solely because their batch completed. The pilot should test the partner's actual ability to sustain batch integrity.

---

## 9. Camera scanning and offline behaviour

### 9.1 Browser camera scanner

- Build a reusable `QrScanner` component using `navigator.mediaDevices.getUserMedia` (rear camera preference `facingMode: environment`). **Serve only over HTTPS** (except local development).
- Use robust local QR decoding. Suggested library: `@zxing/browser` (or audited equivalent); may feature-detect the native `BarcodeDetector` API but **must provide a fallback** because native support varies across browsers. Pin and test actual versions.
- Test **iOS Safari** and **Android Chrome** on real devices; an emulator alone is insufficient.
- Start camera only after user interaction; stop every video track on close, page change, lock, role change and completion; show accessible fallback if permission denied or no camera.
- Avoid scanning multiple frames for the same code: add 1–2 second duplicate debounce + server idempotency.
- Show explicit validation feedback, type mismatch (`Expected BAG, scanned ITEM`) and retry UI.
- Provide manual ID entry for QR damage, with appropriate validation and an audit reason; support USB/Bluetooth 2D scanners that emulate keyboard input at fixed warehouse stations.
- Design QR labels with sufficient print size/error correction to be readable in realistic lighting; validate the real physical labels during pilot.

### 9.2 Connectivity strategy

**MVP minimum:** foreground online scanning with network awareness and clear error handling. Any scan not acknowledged by backend remains **Not Saved**, and users cannot be misled into thinking it changed inventory.

**Preferred pilot enhancement:** limited offline capture using an encrypted-at-rest (where practical), authenticated on-device queue in IndexedDB and a visible `Pending sync: N` counter. Queue event IDs, scanned identifiers, action/context, device time and idempotency keys; do not cache customer door codes or broad customer records. On reconnect:

- Revalidate **every** queued event on server using current entity versions and permissions.
- Apply **ordered dependencies** (e.g. bag assignment → loading → delivery; delivery and collection separate).
- Return per-event results: `applied`, `duplicate`, `conflict`, `rejected`.
- Never auto-merge contradictory state; block completion when required events remain conflicted.
- Warn users that scans not synced may prevent another employee/team from reliably seeing stock state; supervisors get a reconciliation queue.
- Require fresh authentication/session checks before applying offline mutations.

Make a conscious decision on the build/launch gate for offline support after observing actual warehouse and customer-building connectivity. **Do not quietly advertise offline functionality if it is not implemented.**

---

## 10. API contract (illustrative; adapt to existing backend)

Prefer typed REST/JSON with documented request/response schemas and shared runtime validation. These are **proposed routes**, not claims about existing APIs.

| Method | Route | Function |
|---|---|---|
| `GET` | `/api/staff/me` | User, permissions, assigned team/site |
| `GET` | `/api/staff/work-queue` | Role-specific tasks for day/site |
| `GET` | `/api/staff/routes/today` | Assigned team routes, windows, manifests |
| `GET` | `/api/staff/visits/:id` | Authorised visit detail + service lines |
| `POST` | `/api/staff/qr/resolve` | Resolve scanned identifier type and permitted task context |
| `POST` | `/api/staff/sets` | Start draft SET assembly from package template |
| `POST` | `/api/staff/sets/:id/items` | Scan/validate one ITEM into draft SET |
| `POST` | `/api/staff/sets/:id/finalise` | Validate complete SET and make Ready |
| `POST` | `/api/staff/visits/:id/reserve-set` | Dispatcher/backend reserves Ready SET |
| `POST` | `/api/staff/visits/:id/assign-bag` | Pair already-reserved SET QR with available BAG QR |
| `POST` | `/api/staff/loads` | Verify/load BAG onto route vehicle |
| `POST` | `/api/staff/visits/:id/arrive` | Mark visit arrival with scanned BAG |
| `POST` | `/api/staff/visits/:id/install` | Confirm fresh set installed for service line |
| `POST` | `/api/staff/visits/:id/collect` | Confirm old set collected in BAG for service line |
| `POST` | `/api/staff/visits/:id/outcome` | Finish/partially finish/fail with reason |
| `POST` | `/api/staff/returns/receive` | Record BAG physical receipt at warehouse |
| `POST` | `/api/staff/returns/:id/items` | Scan and reconcile actual dirty ITEM |
| `POST` | `/api/staff/returns/:id/finalise` | Close/flag discrepancies; no silent reassignment |
| `POST` | `/api/staff/laundry/batches` | Create or update traceable batch |
| `POST` | `/api/staff/laundry/batches/:id/qc` | Release specifically verified items / exceptions |
| `POST` | `/api/staff/bags/:id/sanitise` | Record hygiene release for bag |
| `POST` | `/api/staff/exceptions` | Create exception with evidence/reason |
| `GET` | `/api/staff/entities/:kind/:id/history` | Authorised custody and audit timeline |

**All mutation requests:** `Idempotency-Key` header or `clientEventId` UUID, `expectedVersion` where relevant, `actor` resolved from authenticated server identity (not trusted request body), and server-generated `eventId`/timestamp on success. Use a standard error format with machine-readable `error.code` and human-readable `error.message`.

**Illustrative pair request:**

```json
{
  "visitId": "VIS-2026-000123",
  "visitLineId": "VL-01",
  "setQr": "US1:SET:SET-00287",
  "bagQr": "US1:BAG:BAG-0014",
  "expectedSetVersion": 4,
  "expectedBagVersion": 2,
  "clientEventId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Illustrative response:**

```json
{
  "result": "applied",
  "eventId": "EVT-009231",
  "bag": { "id": "BAG-0014", "status": "packed_clean", "version": 3 },
  "set": { "id": "SET-00287", "status": "packed_in_bag", "version": 5 },
  "visitId": "VIS-2026-000123"
}
```

**Expected error codes:** `WRONG_QR_TYPE`, `UNKNOWN_QR`, `NOT_AUTHORISED`, `WRONG_SITE`, `WRONG_VISIT`, `ITEM_ALREADY_ASSIGNED`, `INVALID_PACKAGE_CONTENTS`, `SET_NOT_RESERVED`, `BAG_NOT_AVAILABLE`, `BAG_NOT_SANITISED`, `ALREADY_SCANNED`, `STATE_CONFLICT`, `OFFLINE_REVALIDATION_FAILED`, `VISIT_ALREADY_COMPLETED`, `INCOMPLETE_MANIFEST`, `EXPECTED_ITEM_MISSING`, `UNEXPECTED_ITEM`.

---

## 11. Security, privacy and operational safeguards

- HTTPS/HSTS, secure session management via existing identity system, short-lived sessions with refresh policy, explicit logout; avoid long-lived tokens in `localStorage` where a secure session cookie is viable.
- Server-side authorisation for **every** entity and action: employee, site, assigned visit/team and role. QR codes grant no access by themselves.
- Encrypt sensitive data in transit and at rest; do not place property entry codes in analytics, crash reports, push notifications, QR labels or unsecured offline caches.
- Audit all mutations, privileged corrections, login/security activity and failed permission checks. Record actor, source device/session, timestamps, entity IDs and reasons; avoid logging full personal addresses unless essential.
- Limit data retained on shared/partner devices; clear protected caches at logout. Provide remote session revocation for lost employee phones.
- Scope external warehouse/laundry accounts to the outsourced site. Show customer identifiers only when necessary for custody/return reconciliation; avoid broad customer CRM access.
- Validate all inputs with schemas; enforce rate limits on QR resolution/login; reject forged entity ownership and mass assignment; implement object-level checks (including `visitId`, `bagId` and `setId`).
- Ensure backup, recovery and migration rollback plan consistent with existing backend. No production testing against real customer data without permission.
- Photograph of made beds, worker location tracking, and customer access-code storage are **not MVP defaults**; require separate privacy/retention/access decisions.

---

## 12. Nonfunctional requirements and pilot targets

The following are **proposed test targets**, not established business metrics:

| Quality | Acceptance target |
|---|---|
| Mobile support | Recent iOS Safari and Android Chrome tested on at least 2 real devices of each ecosystem, including a lower-end phone |
| Camera first scan | Typical QR acquired within **≤ 3 seconds** in pilot lighting at usable label distance (record results; tune labels/camera accordingly) |
| Backend acknowledgement | P95 scan action acknowledgement **≤ 2 seconds** on reliable Wi-Fi/4G under pilot load (excluding human confirmation and poor network) |
| Duplicate safety | Repeated same scan cannot create duplicate assignments, visits or intake events |
| Critical integrity | **Zero** silently double-assigned items, sets or bags in concurrency tests |
| Usability | A trained worker completes routine scanning without needing to know database relationships |
| Audit | 100% of state changes attributable to an employee or named system process with history |
| Route/view freshness | Assigned visit/manifest changes visible on refresh; push updates or polling preferred |
| Observability | Structured logs; key events and exceptions surfaced to operations without raw customer secrets |
| Maintainability | Typed code, tests, OpenAPI/contract docs, deployment/runbook, environment setup |

Be tolerant of small QR tags, fabric folds, variable smartphone cameras, low lighting, dirty bags, and gloves where relevant. Include camera torch toggle only where browser/device supports it; graceful fallback required.

---

## 13. Testing and acceptance scenarios (must automate where feasible)

Provide seed data and reproducible E2E tests for the following (minimum):

1. **Stock → SET:** create king SET from seven valid unique ITEMs; verify exact membership and `ready_unallocated` with no BAG.
2. **Invalid pack:** reject wrong size/category, duplicate ITEM, unavailable/quarantined ITEM, incomplete set.
3. **Reservation:** two concurrent reservations of same Ready SET; exactly one succeeds.
4. **Bag allocation order:** BAG cannot be assigned before SET reservation; unavailable/unsanitised BAG rejected.
5. **Driver load:** correct BAG changes custody; wrong BAG/vehicle blocked.
6. **Week 1 first visit:** install SET-A; customer owns SET-A; original BAG returns empty and is sanitised.
7. **Week 2 normal exchange:** deliver SET-B in BAG-02, confirm installed, collect old SET-A into same BAG; customer owns SET-B, BAG carries expected SET-A.
8. **Warehouse BAG arrival:** BAG receipt alone does not mark constituent SET-A ITEMs as physically received.
9. **Return reconciliation complete:** scanning all seven expected ITEMs marks those ITEMs verified dirty at laundry, closes SET-A appropriately.
10. **Missing item:** scan six of seven; show missing ITEM ID and create exception; never pretend the seventh returned.
11. **Wrong item:** an ITEM from another set is flagged, not silently merged into customer's return.
12. **Partial visit:** delivery succeeds but collection fails; independent statuses, no false dirty return.
13. **Final pickup:** empty bag sent without fresh SET; collects previously installed SET and removes active customer inventory only on valid collection.
14. **Failed access:** no delivery/collection success; assigned clean SET not marked installed.
15. **Sanitisation:** dirty-return BAG cannot be used for next clean SET until released.
16. **Concurrent duplicate scans:** replayed or simultaneously submitted scans are idempotent; stale version yields safe conflict.
17. **Permissions:** warehouse user cannot see door code; driver cannot change package definition; unassigned maid cannot access another visit.
18. **Device scan:** iOS/Android camera permission, denied permission, scan success, torch fallback, app background/resume, video track release.
19. **Network failure:** unacknowledged scan visibly unsaved; if offline queue enabled, ordered sync with conflicts and safe retry.
20. **Laundry traceability:** no item clean release without actual verifiable batch/individual-item basis; missing item stays unavailable.

### 13.1 Seed fixture

```text
Customer Sarah — King 1 bed, weekly visit
Package KING_STANDARD = [fitted x1, flat x1, duvet cover x1, pillowcase x4]
SET-A = ITEM-001...ITEM-007 (historically installed)
SET-B = ITEM-101...ITEM-107 (ready clean, wrapped and QR-labelled)
BAG-02 = empty, sanitised, available
VISIT-123 = assigned to Team-1 (Driver-1, Maid-1), 12:00–15:00

Expected after visit:
  Sarah.installedSet = SET-B
  SET-A.status = dirty_collected_unverified
  BAG-02.currentCargo = expected_dirty_return(SET-A)
  SET-B.memberItems.location = with_customer (inferred)
  SET-A.memberItems NOT marked physically received until dirty ITEM scans
```

---

## 14. Architecture and implementation approach

### 14.1 Tech preferences (adapt to current codebase)

- **Frontend:** TypeScript + existing company-supported framework (React with Vite or Next.js is reasonable if starting standalone); responsive CSS design system; installable **PWA** optional where useful.
- **Scanner:** `getUserMedia` + tested ZXing-based decoder; feature-detected native `BarcodeDetector` may be a performance enhancement, not the only decoder.
- **Backend integration:** typed API client generated/validated against OpenAPI; adapter isolating existing vendor/dashboard endpoints; consistent domain operations rather than direct table manipulation from frontend.
- **Validation:** shared schema library where feasible; backend has final authority.
- **State:** server-authoritative query cache; explicit mutation state, error handling and invalidation; no client-simulated success before server acknowledgement.
- **Tests:** unit tests for QR and state logic, API integration/contract tests, E2E browser tests, and physical-device scan tests.
- **Monitoring:** event/action logs, scan failure rate, per-visit exception tracking, retry/conflict counts.
- **Deployment:** separate development/staging/production environments, secrets management, CI checks, reproducible deployment, backups/rollback.

**Architecture principles:** modular monolith is acceptable at pilot scale; do not introduce microservices or queues unless required by existing architecture or reliable offline/event processing. Route optimisation is a separate backend integration; the staff app consumes the resultant visit order and assignments.

### 14.2 Suggested folders (adapt as needed)

```text
apps/staff-web/
  src/
    app/               # routes, guards, app shell
    features/auth/
    features/scan/
    features/sets/
    features/packing/
    features/loading/
    features/visits/
    features/returns/
    features/laundry/
    features/exceptions/
    components/        # task cards, QR camera, confirmations
    api/               # typed client + adapters
    domain/            # enums/types/pure rules
    offline/           # optional event queue + syncing
    styles/
  tests/
    unit/
    e2e/
    integration/
docs/
  INTEGRATION_GAP_ANALYSIS.md
  API_CONTRACT.md
  ROLE_PERMISSION_MATRIX.md
  STATE_TRANSITIONS.md
  DEPLOYMENT_RUNBOOK.md
  OPERATOR_GUIDE.md
```

---

## 15. Development phases and deliverables

### Phase 0 — Discovery and gap analysis **(mandatory before major build)**

**Work:** Inspect existing source/backend/dashboard, identify production source of truth, map inventory entities/statuses/QR formats, confirm integration path, identify missing backend functionality. Inspect external laundry process and partner permissions.  
**Deliver:** `INTEGRATION_GAP_ANALYSIS.md`, proposed API contract, migration plan, unresolved question register, complexity/risk assessment.  
**Gate:** No irreversible schema changes or production deployment without agreed mapping.

### Phase 1 — App shell, auth, scan foundation

**Work:** Responsive login, role-aware home, work queue, camera QR component, typed QR resolver, scan permissions and feedback, sandbox/test backend, audit events.  
**Deliver:** Running app usable on Android/iPhone; QR scan of sample ITEM/SET/BAG; manual fallback; role tests.  
**Gate:** Scans resolve correct entity type and do not mutate inventory without a task-specific authorised action.

### Phase 2 — Warehouse ready stock and dispatch

**Work:** ITEM→SET assembly, category/count validation, Ready SET storage, visit reservation integration, SET→BAG pair scan, BAG sanitisation validation, vehicle load manifest.  
**Deliver:** End-to-end ready-to-vehicle flow against integrated staging backend.  
**Gate:** Cannot double-assign ITEM/SET/BAG; no bag needed for ready stock; customer allocated before bag.

### Phase 3 — Driver/maid service visit

**Work:** Assigned routes/visits, team roles, access-note gating, BAG scan at arrival, separate install/collect outcomes, bag reassignment to expected dirty SET, first/final visit, no-access and partial success.  
**Deliver:** Phone-based normal Week 1/Week 2/final visit workflows.  
**Gate:** Correct installed SET remains with customer after BAG leaves; delivery and collection never falsely linked as one success.

### Phase 4 — Warehouse dirty reconciliation and laundry QC

**Work:** BAG arrival, per-ITEM dirty scanning, shortage/extra/damage cases, laundry batch/QC release or post-clean scan fallback, BAG sanitisation, dashboard status history.  
**Deliver:** Complete closed-loop test with known item IDs, exception inbox and usable audit trail.  
**Gate:** Scanning returned BAG does not auto-credit unscanned ITEMs; no dirty bag reused clean without sanitation.

### Phase 5 — Pilot hardening and go-live

**Work:** Real phone/laundry tests, concurrency and unreliable-network tests, performance baselines, permissions audit, backup/rollback, staff training sheets, bug fixing, optional offline queue, monitoring.  
**Deliver:** Deployed authenticated staff app, runbook, onboarding guides, acceptance report and agreed pilot support procedure.  
**Gate:** All critical acceptance scenarios pass; no open stock-integrity/security blocker.

### Later phases (not prerequisites to start coding)

- Improved offline queue and automatic background sync (only after validating browser constraints).
- Optimised fleet routing and live rescheduling from Google Route Optimization API in the dashboard.
- Warehouse hardware-scanner input optimisations and label printing station.
- Route/service analytics, scan KPIs and inventory loss reporting.
- Push notifications, bilingual UI, multi-site operations, RFID investigation if business scale justifies it.

---

## 16. Required coding-agent output and working method

1. **Inspect first**, without assuming API access or repo structure.
2. Write an implementation plan with traced requirements, dependencies and unknowns. Log assumptions; choose safe defaults where not a blocker.
3. Implement in the **existing repo** if accessible/appropriate; otherwise create a clean standalone staff-web frontend plus an **adapter layer** and working mock server. Clearly label mock operations and never portray them as live dashboard integration.
4. After each phase, run tests, demonstrate the normal flow, and present evidence (screens, logs/test results, sample API calls).
5. Supply database migrations (if necessary), rollback scripts, environment example without credentials, seed fixtures, and deployment instructions.
6. Maintain a change log and decision record. Escalate only blockers that would risk production data integrity, permissions, or irreversible integration choices.
7. Do not hard-code customer data, account secrets, server URL, scanner device model, package contents or warehouse address.
8. Do not silently change the approved **customer allocation before bag allocation** sequence or the **same physical bag repurposed for expected dirty collection** rule.
9. Finish with an explicit requirements matrix: **Implemented / Tested / Deferred / Blocked**, with links to evidence or open issues.

### Definition of done for the pilot

The solution is ready for pilot when staff can, from real phones, authenticate and perform the agreed **ITEM → SET → reserve visit → SET+BAG → load BAG → install fresh SET → collect old SET in same BAG → warehouse BAG receipt → verify dirty ITEMs → laundry/QC → new SET** cycle; every action is recorded in the existing backend or an explicitly approved integrated service; exceptions do not falsify inventory; role permissions, device behaviour, critical concurrency, and operational acceptance tests pass.

---

## 17. Open decisions to surface during discovery

These are **not instructions to stop building**; use safe documented assumptions and identify their impact.

| Topic | Default assumption / discovery action |
|---|---|
| Existing backend APIs | Reuse existing where possible; create missing task endpoints server-side with vendor/developer agreement |
| Staff authentication | Reuse existing session/identity service and implement role-based permissions |
| Device ownership | Existing staff smartphones for pilot if approved; test low-end Android and iPhone |
| Offline operation | Online MVP with visible failure; optional offline queue only after field connectivity validation |
| QR payloads | Reuse existing identities; wrap with typed mapping if needed, avoid relabelling inventory unnecessarily |
| Package composition | Defined in existing `Packages`/`Categories`; support versioned template differences, not fixed 7 |
| Sets per bag | One active SET per BAG during pilot; multiple bags allowed per multi-bed visit |
| SET QR packaging | Temporary QR on protective wrap, removed on installation |
| Clean/dirty cross-contamination | Use protected dirty-linen liner and require BAG sanitisation before next clean load |
| Laundry batch traceability | Confirm partner can track items through batch; if not, add per-ITEM post-wash receipt scanning |
| Route data | Pull team/route/visit assignment from existing backend; route optimisation itself is separate |
| Correction authority | Supervisor/admin with written reason and immutable event trail |
| Access instructions | Display only in authorised visit context, no general cache or logs |
| Pilot quality thresholds | Confirm with operations using measured on-site scans, time and error data |

---

## 18. Source basis and implementation references

### Uber Sheets project source documents

- **App Concept and Workflow.docx** — initial business concept, individual linen QRs, three-hour windows and customer visits.
- **Uber Sheets Demo.docx** — current dashboard's described Categories, Products, Packages, Briefcases, Deliveries, Collections and manual status steps.
- **Uber Sheets — Scanning & Inventory Lifecycle v1** — approved target operating approach: digital SET separate from physical BAG, pre-assembly before customer reservation, bag allocation after reservation, combined delivery/collection, verified dirty reconciliation, QC, bag sanitation, exception flows.
- **Project decisions in conversation (Nov–Dec 2026)** — driver + maid teams, many unattended visits, outsourced co-located warehouse/laundry, mobile-first staff web app using phone camera.

### Public technical references (verify latest docs during implementation)

- MDN — [`getUserMedia()` and secure-context requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- MDN — [`BarcodeDetector` browser availability](https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector)
- ZXing browser scanner — [`@zxing/browser` repository](https://github.com/zxing-js/browser)
- OWASP — [API Security Top 10](https://owasp.org/API-Security/)

**Final instruction:** Build around **physical custody, role-specific actions, explicit scan verification, and a single authoritative inventory history**. Do not interpret a BAG scan as proof of all ITEMs, and do not equate physical BAG identity with digital SET identity.
