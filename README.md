# Coop Chicken kitchen forecast

The landing page offers a Toast hourly chicken sales CSV upload (primary) and a clearly labeled prototype Toast login (secondary). Uploaded data is processed in browser memory only, is not sent to a server, and is not restored after refresh. The dashboard hides the upload action after entry. Refreshing returns to the landing page. The prototype login uses bundled aggregate sample history in `dist/toast-demo.json`, labeled DEMO DATA on the dashboard; it performs no real authentication or Toast API call, requests no credentials, and has a Log out action. CSV uploads use only their selected file and never fall back to demo data.

Run `npm start` and open http://localhost:4173. Run `npm test` for upload and forecasting checks. No install or build is required.

## Upload format

Required columns: `date,location,hour,fried_chicken_pieces_sold`. Column order may vary and extra columns are accepted. Dates use YYYY-MM-DD; hours run 11:00 through 21:00; sales are nonnegative whole chicken-piece counts. Include all eleven hours for each location/date, using 0 when no pieces sold. Duplicate location/date/hour rows are rejected. Files must be CSVs smaller than 10 MB. BOM, CRLF, quoted commas and escaped quotes are supported.

This is the supplied normalized Toast hourly chicken format, not an arbitrary unprocessed Toast export. The location dropdown is populated from the uploaded file. Each location × weekday × hour is averaged across observed matching days. Missing weekday history produces an unavailable state, never zero or another weekday's forecast. The page shows the filename, historical date range and matching-day sample count.

Hourly cooking targets round means up to whole pieces. Chart labels show expected sales to one decimal place. The clock uses America/New_York. The dataset defines recorded sales slots from 11:00–21:00 (ending 22:00); no demand is imputed outside that window.

## Hourly start, lead time and holding

All production is assumed to start at the top of the hour, be ready 12 minutes later, and remain usable for 90 minutes from readiness. The planner carries earlier stock across hour boundaries and assigns each hour only the forecast demand after earlier lots expire, up to the new lot's expiry or 22:00 closing. Expected sales are uniform within each source hour. Quantities round up once per hourly lot. This can leave a small rounding surplus.

Example: on Monday at Fishtown, the 20h lot is ready 20:12 and expires 21:42. The 21h target covers only 21:42–22:00: 18/60 × 3.75 expected pieces = 1.125, rounded up to 2. The pre-opening 10h lot covers the start of 11h service until 11:42. The 90-minute hold is the user's operating input.

Per the user, batch size and fryer capacity are ignored for now. Targets may exceed 24 pieces and do not schedule individual batches or sequential fryer cycles. The UI shows only hourly quantities and a next-hour countdown, with no exact drop times. Cooking bars and the expected-sales line use the same actual clock-hour axis.

This is a static plan assuming previous hourly quantities were cooked. No actual sales, batch completion, opening stock, leftovers or stockouts are tracked. The top-of-hour production and 12-minute readiness are planning simplifications when multiple sequential batches are required.
