# Coop Chicken kitchen forecast

The landing page offers a Toast hourly chicken sales CSV upload (primary) and a clearly labeled prototype Toast login (secondary). Uploaded data is processed in browser memory only, is not sent to a server, and is not restored after refresh. The dashboard hides the upload action after entry. Refreshing returns to the landing page. The prototype login uses bundled aggregate sample history in `dist/toast-demo.json`, labeled DEMO DATA on the dashboard; it performs no real authentication or Toast API call, requests no credentials, and has a Log out action. CSV uploads use only their selected file and never fall back to demo data.

Run `npm start` and open http://localhost:4173. Run `npm test` for upload and forecasting checks. No install or build is required.

## Upload format

Required columns: `date,location,hour,fried_chicken_pieces_sold`. Column order may vary and extra columns are accepted. Dates use YYYY-MM-DD; hours run 11:00 through 21:00; sales are nonnegative whole chicken-piece counts. Include all eleven hours for each location/date, using 0 when no pieces sold. Duplicate location/date/hour rows are rejected. Files must be CSVs smaller than 10 MB. BOM, CRLF, quoted commas and escaped quotes are supported.

This is the supplied normalized Toast hourly chicken format, not an arbitrary unprocessed Toast export. The location dropdown is populated from the uploaded file. Each location × weekday × hour is averaged across observed matching days. Missing weekday history produces an unavailable state, never zero or another weekday's forecast. Demo sessions remain labeled DEMO DATA; source and trend details are omitted from the chef display.

Hourly cooking targets round net additional demand up to whole pieces; rounding surplus carries forward. The sales curve shows hourly historical averages. The clock uses America/New_York. The dataset defines recorded sales slots from 11:00–21:00 (ending 22:00); no demand is imputed outside that window.

## Current-hour plus full-next-hour coverage

At each top-of-hour boundary, the planner sums forecast sales for that entire hour and the next entire hour, subtracts projected stock from earlier cooking, clamps at zero, and rounds the additional requirement up to whole pieces. It then subtracts current-hour expected sales to carry the remaining stock into the next hour. Fractional expected consumption and rounding surplus are retained between hours so demand is not counted twice.

Formula: cook[h] = ceil(max(0, sales[h] + sales[h+1] - stockAtStart[h])). Then stockAtStart[h+1] = stockAtStart[h] + cook[h] - sales[h]. Missing outside-service sales are zero. Initial stock is zero in the UI; the 10h pre-opening cook covers 11h sales. The 20h cook tops up to cover both 20h and 21h; the final 21h cooking target is zero because that hour is already covered. The horizon stops at 22:00 closing.

Example, Fishtown Monday: 10h cooks 11. At 11h, projected stock is 11; sales for 11h+12h are 11+29.125=40.125, so cook ceil(40.125−11)=30. After 11h sales, stock is 30. At 12h, sales for 12h+13h are 29.125+23=52.125, so cook ceil(52.125−30)=23. Stock after 12h is 23.875. This retains the earlier rounding surplus rather than adding two complete hours of cooking every hour.

Per the user, the 90-minute holding limit, batch size and fryer capacity are ignored for now. There is no stock expiry. Production is assumed to start at the top of each hour, ready 12 minutes later. Earlier stock already covers the current hour while new cooking finishes. Quantities are not split into individual fryer batches. Cooking bars and the stepped expected-sales line share the actual clock-hour axis. The UI shows only hourly targets and a next-hour countdown, without exact drop times or explanatory model text.

This is a static plan assuming all earlier targets were cooked and actual sales matched their forecast. The user-facing app does not track actual stock, actual sales, completed cooks or leftovers; it does not take a live stock input. A zero-stock initial condition, unlimited holding and simplified throughput are planning assumptions, not operating or food-safety recommendations.
