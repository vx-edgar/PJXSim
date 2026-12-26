# Zones: projects inside a project

Asked by Edgar on 2026-12-26: zones in one project, a report for each, "like a nested project, so it won't take everything in 1 scene", each zone with the same model or a different one. He approved "a separate scene per zone" on 2026-12-26, with pictures of the Zone menu and the reports.

## Why

A venue has several areas (entrance, main stage, lounge), each with its own document for its own crew or client. In one scene the report always counts everything, and a big venue gets heavy.

## What it does

- **Zone** menu beside **Option**, top right: switch, new empty zone, new zone with the same model, duplicate, rename, delete, reports. A project without zones works as before; adding the first new zone turns what is there into Zone 1.
- Each zone has its own scene, design options, saved views, display layers, analysis settings and report pages and text. Name, logo, share links and imported files belong to the project. A model used in several zones is stored once, and each zone places it on its own.
- Only the open zone is on stage. Each zone keeps its camera while the project is open.
- **Report**: `Open report` is for the open zone; `Open all N zone reports` opens one page with a tab per zone, each its own document with its own page numbers and its own PDF.
- **Share preview**: options of every zone can be ticked; the client's view moves to the zone they pick.

## Approaches

| Way | Trade-off |
|---|---|
| **Zones in one file, one level above the design options (picked)** | One file, one Save, one share folder entry; reuses the swap that options already use |
| A project that links to other project files | Files get lost or renamed; saving, locking and sharing would need to handle several files |
| Zones as groups of saved views in one scene (first proposal) | Everything stays in one scene, which Edgar does not want |

## How

- `project.zones: { id, name, data? }[]`, `activeZoneId`. The project's own fields are the active zone's; the others wait in `data` (`model/options.ts`, `model/zones.ts`). Same idea as `layers[].stage`.
- Option ids are unique in the whole project, so `inOption(p, id)` also finds an option in another zone. Share links keep working whichever zone is open.
- Files with zones are `schemaVersion` 4; files without stay 3, so older versions still open those. An older version must refuse a file with zones: it would throw away the models of the other zones.
- `share/on-stage.ts` puts one zone or option on stage at a time for reports and share previews.
- A client's file never holds zones that were not ticked.

## Not in it

An overview with all zones together, light passing from one zone to another, moving items between zones other than copy and paste, one list of equipment over all zones.

## Plan

1. Model, file format, look-only and pieces, with unit tests.
2. Zone menu, camera per zone.
3. Reports for every zone.
4. Share preview, live link, cursor.
5. Help, guide, checklist, e2e, pictures.
