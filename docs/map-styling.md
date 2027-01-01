# Map styling

The route map (coverage) and the live traffic map share one frame, `CoverageMapFrame` (`web/src/map/components/CoverageMapFrame.tsx`). It draws the grayscale basemap in the light theme and the dark flavor in the dark theme. Paths are relative to the repository root.

## Shared pieces

- `MARKER_PALETTES` (`web/src/map/draw/routeColors.ts`): marker ink, outline and `edgeInk` for each theme.
- `edgeColor(color, palette)` (same file): shades a colour toward ink on the light basemap; the dark palette returns it unchanged.
- `ROUTE_CASING_EXTRA` (`web/src/map/draw/routeColor.ts`): extra width of the outline under a route line.
- `DISTANCE_GRADIENT_COLORS` and `journeyColor` (`web/src/map/journey.ts`): the journey-time gradient.
- `useDarkScheme` (`web/src/map/hooks/useDarkScheme.ts`): the current theme.
- `liveScaleColors` and `liveGreyColors` (`web/src/live/liveClassification.ts`): the live traffic levels and greys.

## Rules

- Take colours and outlines from these helpers. Do not add hex values to a map component.
- On the light basemap, give coloured lines a darker edge with `edgeColor`, and give dots the palette outline.
- Keep filled dots at 0.75 opacity or more on the light basemap; lower values look muddy.
- Legend swatches read the same constants as the map, so they cannot drift from it.
- Check every map change in both themes with realistic data density. Put a light and a dark screenshot in the pull request.
