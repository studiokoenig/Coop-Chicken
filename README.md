# Coop Chicken kitchen forecast

A buildless kitchen dashboard with a large current-hour cooking target, slot countdown, a daily expected-sales curve with labeled hourly piece counts, and remaining hourly targets. The screen contains two panels, with the live clock inside the current-hour panel and a floating location selector for Fishtown and Northern Liberties. The live clock uses America/New_York.

Run `npm start` and open http://localhost:4173. Run `npm test` for forecasting checks. No install or build is required.

## Model

Source: `data/toast_hourly_sales.csv`, 1,232 rows spanning 24 August–18 October 2026. Every location × weekday × hour cell has eight observations. `dist/model-data.json` stores the cell means. Hourly targets round each mean up to a whole piece. The chart labels show the historical mean sales to one decimal place; cooking targets round those means up. Recorded slots run from 11:00 through 21:00 (ending at 22:00); no demand is imputed outside that window.

Fishtown averages about 183–185 pieces on Monday/Tuesday and 224–226 on Friday/Saturday. Northern Liberties rises from about 145 on Monday to 217 on Saturday. Both show lunch and dinner peaks separated by an afternoon trough. Dinner shifts earlier at Fishtown on Friday/Saturday (17:00 peak); Northern Liberties peaks at 18:00 throughout the week.

The old schedule cooks 24 pieces hourly from 11:00–20:00 regardless of location/day. It is retained along with the waste log for reference, but neither alters the sales-based baseline. Waste data has no hourly attribution. Demand may be censored by stockouts; the dataset does not identify them.

Hourly numbers are total slot targets, not remaining quantities to cook. There is no live POS or inventory connection, cooking progress, lead-time adjustment, safety margin, weather/event adjustment, or sell-through feedback. This prototype extrapolates historical weekly patterns; it does not claim a validated production forecast.

The UI uses no client secrets, external data service, or framework. Google Fonts has system font fallbacks. Source CSVs remain local source artifacts; only aggregate model data is served in `dist/`.

## Fryer lead time and batches

Cooking windows run 12 minutes before their corresponding sales hours: 10:48–11:48 supplies expected 11:00–12:00 sales, through 20:48–21:48 for 21:00–22:00 sales. The current target, upcoming windows and countdown use cooking time; the expected-sales curve remains on sales time. Targets split into batches of at most 24 pieces, keeping partial final batches (30 pieces becomes 24 + 6). Chefs may stagger drops throughout each cooking window; this is a window total, not an instruction to drop everything at once. No batch completion or inventory is tracked, and no fryer count or extra preparation time is assumed. Uniform within-hour sales is an assumption required by the hourly source data.
