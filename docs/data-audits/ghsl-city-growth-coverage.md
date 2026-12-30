# GHSL city growth coverage sample

## Current Runtime Source

- Runtime tiles in `src/app/api/ghsl-tile/route.ts` are now rendered on demand by `src/lib/ghslCog.ts` directly from AWS Open Data JRC GHS-BUILT-S R2023A Cloud Optimized GeoTIFFs (3 arc-second, ~100 m, WGS84) via HTTP range reads, replacing the earlier 30 arc-second GeoServer WMS proxy evaluated below.

## Historical WMS Audit Scope and method

- Cities: New York, London, Paris, Beijing, Tokyo. This is the five-city comparison set used for this feature.
- Source: JRC GeoServer WMS, GHSL built-up surface at 30 arc-second resolution (roughly 1 km).
- Epochs sampled: 1975 and 2020, the first and last historical epochs used by the map layer.
- Spatial window: a 40 km × 40 km Web Mercator square centered on each city's featured map coordinate.
- Retrieval coverage: one 40 × 40 WMS image per city and epoch. All 10 requests returned HTTP 200 and a complete 40 × 40 image (10/10, 100%).
- Signal comparison: share of rendered pixels with a non-zero GHSL palette index. This is an approximate built-up signal indicator, not a pixel-validity mask or built-up area estimate. The WMS image is rendered and resampled; transparent/zero-valued areas, including water, lower the share.

## Results

| City | 1975 signal pixels | 1975 share | 2020 signal pixels | 2020 share | Change |
| --- | ---: | ---: | ---: | ---: | ---: |
| New York | 1,479 / 1,600 | 92.4% | 1,485 / 1,600 | 92.8% | +0.4 pp |
| London | 1,598 / 1,600 | 99.9% | 1,598 / 1,600 | 99.9% | 0.0 pp |
| Paris | 1,599 / 1,600 | 99.9% | 1,599 / 1,600 | 99.9% | 0.0 pp |
| Beijing | 1,560 / 1,600 | 97.5% | 1,599 / 1,600 | 99.9% | +2.4 pp |
| Tokyo | 1,439 / 1,600 | 89.9% | 1,443 / 1,600 | 90.2% | +0.2 pp |

## Assessment

GHSL retrieval coverage is complete for all five cities at both tested epochs. The signal-share comparison is already saturated in the central London and Paris windows, and coastal water reduces the New York and Tokyo shares. It is useful as a quick signal check, but it cannot rank metropolitan expansion reliably. The map therefore exposes the historical raster as a visual time series; quantitative expansion comparisons should use a larger, consistently defined metropolitan study boundary and the source raster values rather than rendered WMS pixels.

## Source

- [GHSL datasets, European Commission Joint Research Centre](https://human-settlement.emergency.copernicus.eu/datasets.php)
- [JRC GeoServer WMS](https://geospatial.jrc.ec.europa.eu/geoserver/wms)
