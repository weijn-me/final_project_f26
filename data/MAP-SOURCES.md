# Globe boundaries

- File: `world-countries-50m.json`, 756,420 bytes, unchanged upstream download.
- Package: [World Atlas 2.0.2](https://github.com/topojson/world-atlas/tree/v2.0.2).
- Download: [countries-50m.json](https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json).
- Downloaded: 2026-12-11.
- SHA-256: `04342cdc1e3016bcd7db1630de95684d67b79fe3c8c460321e87aef469502394`.
- Provenance: Natural Earth 4.1.0, Admin 0 country boundaries, 1:50m. Geographic coordinates are longitude/latitude degrees, not projected screen pixels. The file contains both country and merged land objects; this project converts only the country object.
- Licenses: redistribution’s ISC notice is retained in `WORLD-ATLAS-LICENSE`; underlying Natural Earth data is [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

## Join and coverage

The atlas has 241 geometries. 69 project records join by their three-digit `m49` values and atlas numeric ids. Kosovo is the only explicit name exception: atlas name `Kosovo` has no numeric id, and maps to the existing project id `XKX`. No name guessing or merging is used for other regions without ids. All 70 records have nonempty geometry in this file; no fabricated polygons or coordinates are added.

The browser derives a representative point from the centroid of each country’s largest spherical polygon, so selecting France centers mainland France rather than a combined center with its overseas polygons. Nine small mainland polygons below 0.00015 steradians additionally receive point markers. Marker position is derived from the same geometry, and target size is enlarged for selection. Search is the precise alternative when nearby markers overlap.

Boundaries are an older, generalized base map. They do not assert current borders, sovereignty, or a separate legal status for overseas and disputed areas. A dataset record colors the atlas country geometry; the source’s separately listed territories have not been added as extra records. Neutral gray means no matching record among these 70 states, not absence of a prohibition. Year colors continue to mean the Countdown timeline’s recorded year, not a uniform enactment or effective date. Legal-source methodology stays in `README.md` and `../docs/PHASE-4.md`.
