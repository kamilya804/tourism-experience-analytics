<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

# Project rules

- Dashboard UI lives in `src/components/dashboard/`, one file per group of panels, composed in `src/routes/index.tsx`. Why: keeps the route file a thin layout.
- Data comes from MongoDB Atlas (database `tourism_analytics`) through server functions in `src/lib/tourism.functions.ts`; the driver and connection live in `src/lib/tourism-db.server.ts`, which reads `MONGO_URI` from the environment or the parent project's `.env`. Shapes, French labels and formatters live in `src/lib/dashboard-data.ts`, not inside components. Why: one place for the data contract, and no secret in browser code.
- The `events` and `messages` collections are seeded by `../scripts/seed_dashboard_collections.py` from real visitors and attractions; the dashboard adds to them. Why: the tourism dataset has no events or messages of its own.
- Visitor messaging (`/messagerie`) uses the `conversations` and `direct_messages` collections, seeded by `../scripts/seed_conversations.py` and written through `src/lib/messaging.functions.ts`. The acting visitor is the `me` search param: there is no login, so any visitor id can be used.
- The report page (`/rapports`) keeps its filters in the URL; measures, scales and insights live in `src/lib/report-model.ts`, the aggregation in `src/lib/report.functions.ts`.
- The country map (`/carte`) uses Leaflet with OpenStreetMap tiles, loaded in the browser only. Country coordinates live in the `countries` collection (from `../scripts/seed_country_geo.py`, cached in `../data/processed/country_coordinates.csv`); a searched city is geocoded once with Nominatim and stored in `cities`. Rating classes live in `src/lib/map-model.ts`.
- The trip planner (`/planifier`) ranks attractions with `src/lib/planner-model.ts`, a TypeScript port of `../app/traveler_ds.py` (co-visits, travel-style lift, disappointment risk). It reads `src/data/planner-model.json` on the server only, not MongoDB. The scikit-learn risk model cannot run in Node, so `../scripts/export_planner_model.py` pre-computes its output per (country, month, attraction); rerun it after retraining. `src/test/planner-model.test.ts` checks the port against reference cases computed by the Python code (`src/data/planner-fixtures.json`).
- The MongoDB driver needs Node (`npm run dev`); it does not run on Cloudflare Workers, Lovable's default build target.
- Charts are hand-built with SVG/CSS using design tokens, not a chart library. Why: exact match with the reference design and safe server rendering.
