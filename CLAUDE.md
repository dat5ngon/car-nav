# Car Nav

Lightweight car navigation app using OpenStreetMap + Leaflet. No API key needed.

## Architecture

- `app.js` -- UI wiring, preferences, recent destinations, toast notifications.
- `map.js` -- Leaflet map, Nominatim place search, OSRM routing, turn-by-turn navigation.
- `style.css` -- Dark theme, mobile-first, driving-friendly large touch targets.

## Services Used (all free, no API key)

- **Leaflet** -- map rendering library (CDN)
- **CartoDB Dark Matter** -- dark map tiles
- **Esri World Imagery** -- satellite tiles
- **Nominatim** -- place search (OpenStreetMap)
- **OSRM** -- routing/directions (demo server)

## Local Development

```
python -m http.server 3004 --bind 127.0.0.1
```

## Script Load Order

`app.js` -> `map.js` (map.js depends on app.js globals)

## Notes

- OSRM demo server is for personal/development use. For production traffic, deploy your own OSRM instance.
- Nominatim has a usage policy: max 1 request/second, include a valid User-Agent. The 400ms debounce on search handles this.
- No avoid tolls/highways/ferries options: OSRM's public demo rejects every `exclude` value ("Exclude flag combination is not supported"), so the toggles were removed. A custom OSRM instance built with excludable classes could bring them back.
- **Start button** opens Google Maps directions in a new tab instead of using in-app turn-by-turn navigation. This provides full Google Maps routing with voice guidance, lane assist, and real-time traffic.
- **Datcraft JS bridge**: when running inside the native Datcraft Android app, `startNavigation()` calls `window.Datcraft.startNavigation(lat, lng, name)` instead of opening Google Maps externally. The native app handles launching Google Maps and creating a floating WebView overlay.
