# Agent live location tracking

Added 2026-12-17. Shows where delivery agents are, live, on a map.

## What users see

| Who | Where | What |
| --- | --- | --- |
| **Agent** | Header pill on every page: *Off duty* / *On duty · Live* | A switch to go on/off duty. The first time, a short screen explains who sees the location; then the browser asks for permission. |
| **Admin** | **Live Map** (sidebar, `/live-map`) | Every on-duty agent in the business, moving live. Click an agent: their route for the last 12 h, speed, battery, the parcels they carry, a Call button and a Follow mode. |
| **Manager** | **Live Map** | Same, but only agents in the teams they manage. |
| **Admin / Manager** | Agent profile, Delivery details | A live map of that agent (profile also shows today's route and km travelled). |
| **Customer** | Public tracking link `/track/:token` | The rider's live position, **only while the parcel is "Out for Delivery"**. No name or phone, just the position. |

## Decisions (and why)

- **Track only while on duty.** Onfleet does the same: no tracking when a driver is off duty or offline. Going off duty also deletes the agent's "current position" row right away. ([Onfleet: Driver location tracking](https://support.onfleet.com/hc/en-us/articles/204339309-Driver-Location-Tracking))
- **Send every 5 s while moving, every 30 s standing still.** Google's Driver SDK defaults to a 10 s interval ([Google Driver SDK](https://developers.google.com/maps/documentation/mobility/driver-sdk/scheduled/ios/vehicle-ready)). We send a bit more often for a smoother map, and skip fixes that moved less than 10 m to save battery and data.
- **Customers see the rider only when "Out for Delivery".** This is the Swiggy / Uber pattern: the rider appears once they are on the way.
- **Route history is kept for 30 days**, then deleted automatically (`LOCATION_HISTORY_DAYS`). One breadcrumb is saved every 20 s, or sooner after 100 m. That's about 1,800 rows per agent for a 10-hour day.
- **Maps: Leaflet + OpenStreetMap tiles**, with no API key and no cost. OpenStreetMap's free tile servers are not meant for heavy commercial use, so **production should set `VITE_MAP_TILE_URL`** to a paid tile provider (MapTiler, Stadia Maps, etc.). Nothing else needs to change. ([OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/))

## How it works

```
Agent phone (browser)                 Backend (Render)                      Dashboards / customer
navigator.geolocation  --socket-->  location:update                         
 (5 s moving / 30 s still)          ├─ check: agent + on duty + valid fix
 offline: keeps 50 points           ├─ memory: latest fix (every fix)
                                    ├─ agent_live_locations   (every 10 s)
                                    ├─ agent_location_history (every 20 s / 100 m)
                                    ├─ fleet:location ----------------------> Admin room / Manager team rooms
                                    └─ track:location (Out for Delivery) ---> customer tracking page
```

- Socket events: `fleet:subscribe` (Admin/Manager), `location:update` (Agent), `fleet:location`, `fleet:agent_status`, `track:location`.
- REST:
  - `GET /api/agents/locations`: Live Map (Admin/Manager).
  - `GET /api/agents/:id/location`.
  - `GET /api/agents/:id/location-history?from=&to=`: max 48 h (Admin/Manager).
  - `POST /api/agents/me/location`: agent fallback when the socket is down.
  - `GET /api/track/:token/location`: public.
- Code:
  - Rules: `backend/src/utils/geo.js`. These are pure functions, tested in `backend/tests/location.test.js`.
  - I/O: `backend/src/services/locationService.js`.
  - Agent phone: `frontend/src/context/LocationSharingContext.tsx`.
  - Map: `frontend/src/components/map/LiveMap.tsx`.
- Guest demo: agents move around Bengaluru by simulation (`frontend/src/services/locationSimulator.ts`), with no real GPS.

## Setup (one time)

1. **Run the migration** in the Supabase SQL Editor: `backend/supabase/migrations/12_agent_live_location.sql`. It is safe to run twice. It adds two tables and changes no existing table.
2. Deploy the backend and frontend as usual.
3. Optional backend env: `LOCATION_HISTORY_DAYS=30` (0 = keep forever).
4. Production frontend env (recommended; example for MapTiler):
   ```
   VITE_MAP_TILE_URL=https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_KEY
   VITE_MAP_TILE_ATTRIBUTION=&copy; MapTiler &copy; OpenStreetMap contributors
   ```

## Known limits and next steps

1. **The app must stay open on the agent's phone.** Browsers pause GPS when a web app is in the background or the screen is locked. We keep the screen awake while on duty (Wake Lock), and the agent sees "Location paused" if it stops. True background tracking (what Onfleet's driver app does) needs the app wrapped as a native Android/iOS app. The usual path is **Capacitor** plus a background-geolocation plugin, sending to the same `POST /api/agents/me/location` endpoint. No backend change is needed.
2. **One backend instance.** The latest positions and rate limits live in memory. If the backend ever runs on more than one instance, add the Socket.IO Redis adapter and move that memory state to Redis.
3. **No destination pin or ETA yet.** Delivery addresses are plain text. Next step: geocode addresses when a delivery is created (store `lat/lng` on `deliveries`). That enables the destination pin, distance left and ETA for customers.
