# TravelWrapped

A browser-only Google Maps Timeline reader and travel video editor. React, TypeScript and Vite compile to static files. The production application has no application server, user database, external map API, remote rendering service, analytics or login flow.

## Try the application

Use a current desktop Chrome or Edge browser on HTTPS or localhost. Click **Watch Example** for the synthetic Sri Lanka film with the Coast instrumental. Remove the soundtrack in the editor if you prefer a silent movie. To see the dashboard, click **Create My Journey** and **Try Sri Lanka demo**. Preview, check the privacy settings, then choose **Render video**. Keep the tab open until the local playback check finishes. Download the result before leaving.

To start with your own Timeline, open **Export guide**, choose Android or iPhone, and save the JSON on your device. Unzip Takeout archives before importing. Multiple JSON files are supported. Import only history you have permission to process.

## Development

Use Node.js 22.12+ or 24 and npm. This project was built with Node 24. Node is a development/build dependency only.

```sh
npm ci
npm run dev
```

Use the localhost link shown by Vite. Double-clicking index.html will not load modules, workers and local map data correctly.

```sh
npm test
npm run build
npm run preview
```

For the one-million-point test use `STRESS=1 npm test` on macOS/Linux or `$env:STRESS='1'` followed by `npm test` in PowerShell. The default large-file test uses 25,000 points.

To test the video pipeline manually, open `/tests/browser.html` on the development origin. Check local export runs a six-second sample. Full HD produces 900 frames and includes the demo soundtrack. The separate /tests/frames.html page shows the title, approach, travel and reveal at fixed timestamps. The recorder and silent WAV checks exercise fallback recording and audio multiplexing. The harness displays PASS after the same browser playback check used by the main app. Test at phone and tablet widths using `/tests/mobile.html`. Neither harness is included in dist.

## Deploy to Cloudflare Pages

The separately supplied static ZIP has index.html at its root. It is suitable for a Pages direct upload. Do not upload the source ZIP as the website.

1. Open Workers & Pages in the Cloudflare dashboard. Create a Pages project using Direct Upload.
2. Upload the static ZIP or the contents of the dist directory. Choose the project name and deploy.
3. On the HTTPS URL, check the Sri Lanka preview and export a short movie. Test the target browsers before opening the site to a large audience.

For Git builds, put the extracted source at the repository root. Choose `npm run build` and use `dist` as the output directory. Set NODE_VERSION to 24 if needed. No secrets are required. See [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) and [Pages limits](https://developers.cloudflare.com/pages/platform/limits/).

An ordinary static HTTPS host also works. Serve JavaScript as JavaScript, include the maps, data and assets directories and keep worker URLs on the same origin. Routes use URL hashes. The optional _headers file configures security and asset caching on Pages. A host that ignores it should set equivalent rules. Keep the site on its own origin.

## Controls and privacy

- Choose one or more years, a month, an inclusive date interval or individual trips. The controls intersect. All history resets time and trip filters without removing privacy zones.
- Click a bar or an active heatmap day to narrow the dashboard. Repeated trips group endpoint areas rounded to 0.01 degrees. This is an endpoint frequency measure, not a road traffic count.
- In Privacy mode, pick a point on the map, enter coordinates, or use a frequently visited point. Choose a radius and click Hide this area. An entire sampled edge is removed when it touches a zone. With sparse points the removed portion may extend well outside the circle. After clipping, the renderer receives separate visible segments. Camera framing uses those visible coordinates only. Zones disable city labels. You can hide dates or the month. The year and any custom title remain visible.
- By default, removed segments contribute no distance. The optional include switch adds hidden distance to the aggregate and distributes the hidden amount over playback, without putting its geometry back. If every route is hidden, choose another range or change the masks before exporting.
- Review the preview before sharing. Privacy circles do not guarantee anonymity. Nearby roads, other routes, names in titles, custom building layers or dates can identify a person.
- The worker keeps normalized history for this open session only. Clear session terminates it. IndexedDB stores device preferences only. No location information goes to a tracking or geocoding endpoint. A same-origin service worker caches only public application resources. It does not cache local imports or generated movies. Browser-private temporary video files can survive an abrupt crash. Clear site storage to remove leftovers. Downloaded files remain under the user's control.

## Distance and timing

The parser dispatches by structure and streams top-level records from Android semanticSegments and rawSignals, iPhone arrays, and legacy timelineObjects or locations. It understands degree strings, geo URIs, E7 coordinates, timestamp fields and relative minute offsets. Raw history uses typed blocks. Extreme single nested records must still fit in memory.

The engine ranks overlapping time intervals by valid recorded activity distance, legacy segment distance and estimated geometry. In matching intervals it uses detailed samples to draw an activity without summing its GPS length again. Trips at different times remain separate. The distance source is stored with each normalized route. Explicit modes are respected. Unknown transport stays unspecified.

Recorded estimates use Turf great-circle distances before display simplification. Movement thresholds, speed limits by mode and a 30-minute tracking-gap rule discard noise. A recorded activity with a valid total and two usable endpoints can span more time. Dashed links show endpoint-only activities. Flights between two known endpoints use an approximate great-circle arc. A line between samples is not a road reconstruction. Visit records do not contribute mileage. Activities without usable geometry can be omitted. Small movements and missing tracking periods can reduce totals. No algorithm can recover unrecorded roads from this file.

Recorded distance is distributed across the retained geometry by edge length. Midnight splits prorate an edge by elapsed time and keep the same trip ID. Explicit offsets are used where present. UTC is the fallback for timestamps with no offset. For a time-zone change inside a sparse interval the preceding point's offset applies until the next sample. Travel time covers retained moving segments. Mileage, detected days and near-boundary splits are estimates where data is incomplete. City/country counts require explicit visit fields, so many real exports show no such counts. Geographic context labels on the map do not count as visits.

## Architecture

| Location | Responsibility |
| --- | --- |
| src/core/parser.ts and import.worker.ts | Incremental JSON reader, normalization and worker messages |
| src/core/engine.ts | Time overlaps, filtering, masks, statistics and geometry reduction |
| src/core/tiles.ts | Unpacks the local vector tiles without location-specific requests |
| src/video/story.ts | Journey weighting, cumulative distance, frame timing and smoothed cameras |
| src/video/film.ts and three.ts | Shared preview/export compositor, map, globe, terrain and original model sprites |
| src/video/encode.ts | WebCodecs, Mediabunny, audio, OPFS, recorder fallback and output checks |
| src/components | Interactive map, charts, editor, privacy forms and download UI |
| public/data | Synthetic Android, iPhone, legacy and Sri Lankan JSON examples |
| tests | Data and animation tests plus browser test pages |

## Rendering and device limits

The default theme is Cinematic Earth. The default output is 1080 × 1920, 30 fps, 30 seconds. The five scenes use scaled proportions of the 33-second storyboard. Each frame is drawn at its deterministic frame index. Trip weights include distance, point count and route repetition. The counter is computed from the current recorded edge and the completed distances. Cinematic Earth projects each route directly at the output resolution. A smoothed camera follows the route at a variable distance. A second filter on zoom limits sudden scale changes at tight bends. The zoomed-out reveal fits the visible network. The app uses a lower-resolution player to reduce GPU and RAM pressure.

Mediabunny encodes one sample at a time with backpressure. H.264 MP4 is preferred, then VP9 or VP8 WebM. The default 30-second demo copies the included AAC soundtrack into the MP4 in the browser when H.264 is available. Other optional audio is decoded locally, trimmed or padded with silence, and encoded as AAC or Opus according to browser support. A short WebM audio padding interval is possible. The live fallback uses MediaRecorder and may drop frames or vary in duration. Its progress is timeline position rather than a verified encoded frame count. File System Access opens a save picker where supported. Direct download uses a blob URL. No frames or files are uploaded.

OPFS streams the output to disk where writable. In-memory fallback output is capped at 220 MiB. The audio input limit is 70 MB. Long audio can still need substantial decode memory. For constrained devices use 480p or 720p at 24 fps. A 4K option is available but the browser, encoder and device still need to support it. The one-million-point test measures the parser and normalizer in Node, not total phone memory. Rendering cannot be guaranteed on every device. The UI offers retry, cancellation and a real-time alternative.

## Maps, themes and hosting costs

Natural Earth provides country outlines, selected roads, water features and place names. For trips within Sri Lanka, Cinematic Earth uses a 4000 × 5600 Sentinel-2 composite across Sri Lanka and part of southern India, paired with an elevation grid. The sample road and rail paths come from OpenStreetMap. The app never snaps imported history to this network. NASA global imagery is suitable for regional views and can look coarse at street level. WebGL 2 enables the MapLibre dashboard and Three.js terrain and model layers. A CPU canvas globe and an interactive 2D map are provided when WebGL is unavailable. Globe mode favors a wide view. The regional terrain uses USGS elevations with vertical exaggeration. Sea shading and the heatmap are illustrative. Optional extrusions use user-supplied, licensed GeoJSON Polygon footprints in WGS84 with a stylized height. There is no bundled worldwide building database or live street service.

The default map is fully local after assets load. The same set of vector tiles is fetched for every region. There is no per-tile third-party quota. As with any static website the host serves the initial assets and receives normal HTTP metadata. Rendering consumes no server CPU or RAM per job. Static traffic, CDN limits and end-user hardware still matter. Change the cache key in public/sw.js when replacing unversioned map assets.

Copy .env.example to .env only for overrides. VITE_MAP_ENGINE=canvas forces the lightweight dashboard. VITE_CACHE_ASSETS=false disables service-worker registration on a fresh origin. Never put private credentials in VITE variables. To swap in another packaged basemap, adapt src/video/assets.ts, the geographic extents in film.ts and terrain.ts and the vector source in core/tiles.ts. The shipped build has no remote tile switch. If integrating a remote map provider, verify terms for storage, attribution, export and redistribution, budget for tile quotas and CORS, update CSP, and require informed opt-in. Tile coordinates could disclose an approximate location. Do not use public OSM servers as an export backend.

See [map credits](public/credits.txt) and [dependency notices](public/THIRD_PARTY.txt). Imported history starts with no soundtrack. The synthetic demo includes an optional original instrumental.

