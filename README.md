# Coop Chicken kitchen forecast

The page requires a Toast hourly chicken sales CSV before displaying any targets. Uploaded data is processed in browser memory only, is not sent to a server, and is not restored after refresh. Use Upload CSV to replace it. The served app includes no bundled sales data or fallback forecast.

Run `npm start` and open http://localhost:4173. Run `npm test` for upload and forecasting checks. No install or build is required.

## Upload format

Required columns: `date,location,hour,fried_chicken_pieces_sold`. Column order may vary and extra columns are accepted. Dates use YYYY-MM-DD; hours run 11:00 through 21:00; sales are nonnegative whole chicken-piece counts. Include all eleven hours for each location/date, using 0 when no pieces sold. Duplicate location/date/hour rows are rejected. Files must be CSVs smaller than 10 MB. BOM, CRLF, quoted commas and escaped quotes are supported.

This is the supplied normalized Toast hourly chicken format, not an arbitrary unprocessed Toast export. The location dropdown is populated from the uploaded file. Each location × weekday × hour is averaged across observed matching days. Missing weekday history produces an unavailable state, never zero or another weekday's forecast. The page shows the filename, historical date range and matching-day sample count.

Hourly cooking targets round means up to whole pieces. Chart labels show expected sales to one decimal place. The clock uses America/New_York. The dataset defines recorded sales slots from 11:00–21:00 (ending 22:00); no demand is imputed outside that window.

## Fryer lead time, holding and batches

The planner works backward from 22:00 closing, grouping expected sales into batches of at most 24 pieces, spanning at most 90 minutes from ready time to final sale. Each batch is rounded up to whole pieces. Drops start 12 minutes before ready time. Batch readiness can move earlier to avoid overlapping fryer cycles, provided its final covered sale remains within the 90-minute holding limit. One batch at a time is assumed; infeasible profiles are rejected rather than scheduling overlapping cycles. Hourly sales are spread uniformly within each source hour. The 90-minute limit is the user's operating input, not an independent food-safety recommendation.

Hourly targets now sum scheduled drops by actual clock hour (including 10h pre-opening production). Planned stock carries across hour boundaries. A zero cooking hour can still have sales covered by earlier fresh batches. With the supplied reference data, the final drop is at 20:18, ready 20:30 and usable for the plan through 22:00; the 21h cooking target is zero. Higher closing demand can still require a later batch. The chart shows cooking quantities as bars and expected sales as a line on the same hourly axis.

Targets remain a static forecast assuming the planned drops happened, not live stock or a command to cook the whole hourly amount now. Exact drop times are shown (rounded down to the displayed minute). No actual sales, batch completion, leftovers, opening stock or stockouts are tracked. Per-batch whole-piece rounding can leave a small surplus. Actual execution changes require updated stock information.
