# Mobility Resort Motegi course data

## Geometry source

- Main racing line: `motegi_gp.gpx`, ONTRACK segment, from [halvar20000/iracing-overlays](https://github.com/halvar20000/iracing-overlays/blob/c311a26d7d61f919e5ce2888ddccc43bb3294fd0/tracks/motegi_gp.gpx) at commit `c311a26d7d61f919e5ce2888ddccc43bb3294fd0`.
- The GPX metadata describes the route as OpenStreetMap-derived and credits OpenStreetMap contributors under the Open Database License 1.0 (ODbL).
- The source route contains 129 waypoints and has a local-plane length of 4817.040 m. It is rescaled horizontally by 0.996748771718 to the official full-course length of 4801.379 m and resampled into 1201 equally spaced points.
- The source loop is clockwise. It is rotated so its progress zero lies at the official start/finish coordinate (36.53298 N, 140.22673 E) published in the TSL Motegi circuit map.
- The route is independently checked against the published I1, I2 and VMax coordinates/distances. The maximum centreline offset to those control coordinates is 1.45 m; the maximum along-track timing-point distance error is 5.8 m.

## Official course references

The Mobility Resort Motegi official Course Guide identifies the road course as:

- Full-course length: 4,801.379 m
- Direction: clockwise
- 14 corners: 8 right and 6 left
- Maximum straight: 762 m
- Track width: 12–15 m
- Maximum elevation difference: 30.4 m
- Published longitudinal gradient: +4.916% to -4.650%
- Published cross slope: 2–6%

Reference: [Official course guide](https://www.mr-motegi.jp/course_m/) and [official Racing Course PDF](https://www.mr-motegi.jp/course_m/pdf/racing_course.pdf). The timing-coordinate cross-check uses the [TSL Motegi Circuit Map](https://www.gt-world-challenge-asia.com/documents/notice/387/Motegi%2BCircuit%2BMap%2BV1.pdf).

## Elevation and rendering notes

The source GPX does not include elevation values. The game path uses a piecewise-linear interpretation digitized from the official elevation graph and normalized to the sampled route's local minimum. Its sampled vertical range is 30.394 m, close to the published 30.4 m. The discrete approximately 4 m path samples produce maximum local gradients of about +4.92% and -4.65%, close to the published +4.916% / -4.650% limits. This is a visual interpretation of the published profile, not a point-by-point survey or GSI DEM extraction.

The renderer skips the old diagram-traced Motegi mesh and generates the asphalt ribbon, terrain heightfield, runoff, kerbs, outer barriers, pit complex, stands and trees from the new route. The road ribbon uses a 13.5 m average width within the official 12–15 m range. Crossfall, exact kerb polygons, pit-lane surface geometry and off-track topography remain procedural approximations.

© OpenStreetMap contributors, ODbL 1.0. Source data is attributed above. See https://www.openstreetmap.org/copyright and https://opendatacommons.org/licenses/odbl/1-0/.
