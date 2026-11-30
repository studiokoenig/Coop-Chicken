# Coop Chicken kitchen forecast

The page requires a Toast hourly chicken sales CSV before displaying any targets. Uploaded data is processed in browser memory only, is not sent to a server, and is not restored after refresh. Use Upload CSV to replace it. The served app includes no bundled sales data or fallback forecast.

Run `npm start` and open http://localhost:4173. Run `npm test` for upload and forecasting checks. No install or build is required.

## Upload format

Required columns: `date,location,hour,fried_chicken_pieces_sold`. Column order may vary and extra columns are accepted. Dates use YYYY-MM-DD; hours run 11:00 through 21:00; sales are nonnegative whole chicken-piece counts. Include all eleven hours for each location/date, using 0 when no pieces sold. Duplicate location/date/hour rows are rejected. Files must be CSVs smaller than 10 MB. BOM, CRLF, quoted commas and escaped quotes are supported.

This is the supplied normalized Toast hourly chicken format, not an arbitrary unprocessed Toast export. The location dropdown is populated from the uploaded file. Each location × weekday × hour is averaged across observed matching days. Missing weekday history produces an unavailable state, never zero or another weekday's forecast. The page shows the filename, historical date range and matching-day sample count.

Hourly cooking targets round means up to whole pieces. Chart labels show expected sales to one decimal place. The clock uses America/New_York. The dataset defines recorded sales slots from 11:00–21:00 (ending 22:00); no demand is imputed outside that window.

## Fryer lead time and batches

Cooking windows start 12 minutes before the sales hours they supply: 10:48–11:48 for 11:00–12:00 sales, through 20:48–21:48 for 21:00–22:00 sales. Current targets, upcoming windows and countdown use cooking time; the daily curve uses sales time. Targets split into batches of at most 24, preserving partial final batches: 30 pieces becomes 24 + 6. Chefs may stagger drops throughout each window. Window totals include pieces already cooked; they are not instructions to drop the whole quantity now.

No live POS, stock on hand, cooking progress, fryer count, extra preparation time, safety buffer, weather/event adjustment or stockout correction is assumed. Uniform within-hour sales is an assumption required by hourly data. This is a historical baseline, not a validated production forecast.

The original source CSVs in `data/` are reference/test fixtures only and are not served in `dist/`. `current_cook_schedule.csv` and `waste_log.csv` do not affect uploaded models. The app has no framework or runtime dependencies. Google Fonts has system font fallbacks.
