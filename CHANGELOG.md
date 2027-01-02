# Changelog

## v0.37.0

**Added**
- "Hoy": "¿Qué has comido?". A meal in one line, typed or dictated ("cené dos huevos, un vaso de leche y pollo con arroz"), is saved with one tap and without leaving the page. A weight ("82,4 kg") too.
- Amounts in words ("dos", "un par de"), kitchen measures ("un vaso de", "una cucharada de", "un puñado de") and foods joined by "con" or by nothing are understood, also in "Registrar".

**Fixed**
- Security: behind a reverse proxy every visitor had the address of the proxy, even with `DPP_TRUSTED_PROXIES` set. Anybody could lock everybody out with wrong passwords, and what is only for the home network was open to all that were signed in.
- Security: a backup or an export downloaded over HTTPS stayed in the browser as if it were the app, and opened in its place without connection.
- Photos are decoded one at a time and made small first: a few big ones together could restart the container.

## v0.36.0

**Added**
- "Deporte": hours of sport per week for the last twelve weeks, with the weekly average. It follows the exercise chosen in "Ver".
- "Deporte" finds the sessions logged twice (the watch and another app sending the same one to Strava) and asks which one stays. The other goes, its calories stop counting twice, and it is not imported again. It can be undone.
- "Progreso": sport has its own card, with the hours per week and the exercises they go to. It is there, like "Mes a mes", also for who logs only sport.

**Changed**
- Workouts from Strava show the sport in Spanish and the title they have there, without internal notes. The list of "Ver" joins the same sport whatever its source.
- Times go without decimals, and in hours from two hours on.
- "Lo de siempre" lists only what was eaten more than once; without any, it offers the last meals at that time of day.
- The chart of the weight ends on the last weigh-in. After a break it was a single dot in an empty box.

**Fixed**
- Strava workouts imported by some older versions had lost their source and looked handwritten: no link, and they could be edited.
- "Historial" and "Hoy": a day with sport and no meals said "0 kcal" eaten, or that there were calories left.
- The scale of a chart repeated figures when its steps were under one unit.
- A message shown while one sheet replaced another stayed behind it, out of reach.

## v0.35.0

**Added**
- "Progreso": "Mes a mes", the last twelve months side by side (days logged, calories, protein, sport and average weight), whatever the range on screen. The last finished year is told in one sentence.

**Changed**
- The tables of "Progreso" line up their figures on the right.
- "Historial" on a wide screen: the two filters sit together.

## v0.34.0

**Added**
- "Registrar": a whole meal in one line, such as "2 huevos, 60 avena y un plátano". Each part shows its best match before it is added, and what is not in the catalogue is said.
- The amount can go before the food, in grams or in portions ("150 pollo", "2 huevos", "medio plátano").

**Changed**
- Searching a food: what you already eat comes first, then the plain food, then brands. A plural also finds the singular.

**Fixed**
- An id too large for the database, or a body that is not an object, answered 500. Both are a 400 now.

## v0.33.0

**Added**
- "Menú": a dish can be repeated on another day, for cooking once and eating twice. The leftovers of a dinner also fit the next lunch, and the shopping list counts both.

## v0.32.0

**Added**
- "Deporte": see one exercise at a time, with its totals and the longest session.
- "Peso": the waist is compared with half of the height, the usual reference.

**Fixed**
- "Días seguidos" said "1 días", and the pace used a hyphen as a minus sign.

## v0.31.0

**Added**
- "Recetas": a filter for the ones that fit in the calories left today, and an order by the ones you make most.

**Fixed**
- Stopping the container took ten seconds and ended in a kill. It now gets the stop signal and closes at once.

## v0.30.0

**Added**
- "Peso" also keeps the waist, on the days it is measured: it shows in the list, in its own chart and as the change in the last three months. It goes into the CSV export too.
- Recipes: how much you eat (from half a portion to two) changes the grams that are logged, and how many people you cook for tells the total amount of each ingredient.

**Fixed**
- Changing the grams of a recipe did not change its calories on the screen until it was logged.

## v0.29.0

**Added**
- "Solo sé las calorías", for eating out: a dish is logged by its name and its kcal, without looking for each food. It is marked "(a ojo)", and there are a few approximate figures to start from.
- "Historial" with a month chosen tells the average kcal and protein per day.

**Changed**
- Tapping the same food twice adds both portions in one line.

**Fixed**
- "Menú > Compra": the buttons offered from the pantry had the grey border of the browser.

## v0.28.0

**Added**
- The shopping list offers what is marked "Poco" or "No" in the pantry, to add it with one tap. Once bought and stored, the pantry shows it as available again.

## v0.27.0

**Added**
- A workout written by hand can be repeated today from its row, as meals already could.
- "Entrenos" sums up the current month next to the last seven days.

## v0.26.0

**Added**
- An empty week in "Deporte > Semana" can repeat the plan of the week before with one tap.

**Fixed**
- Double lines at the end of the lists in "Ajustes".

## v0.25.0

**Changed**
- Recipes and the weekly menu name what you are missing when it is one or two things ("te faltan pollo y arroz"), not just how many.

**Fixed**
- "Progreso" drew the protein goal at a lower figure than the one shown in "Hoy" and "Menú". It now shows the same goal and says from which amount a day counts.

## v0.24.0

**Added**
- "Deporte": each week shows its total minutes, kilometres and calories.

## v0.23.0

**Changed**
- "Peso": each weigh-in shows the change since the one before, and no longer repeats "mañana" on every line.
- "Hoy" is shorter when nothing has been logged yet: the empty "Tu día" is gone, since the top of the page already says so and has the buttons.

## v0.22.0

**Changed**
- "Recetas" on the phone: kcal and protein sit under the name, which now gets the whole width. More recipes fit on the screen and the names break less.
- "Filtrar y ordenar" shows an arrow, so it is clear whether it is open or closed.
- Empty lists no longer show two lines one on top of the other.

## v0.21.0

**Changed**
- Charts are easier to read: the target is a dashed line with its name written on it, there are more dates along the bottom, and "Calorías" and "Proteína" line up side by side.
- The suggested meal reads as a sentence: "Pechuga de pollo 220-250 g, con verdura 250-300 g y arroz 40-50 g en seco."

**Fixed**
- With no meat, fish or eggs in the pantry, the suggested lunch or dinner was a yoghurt with rice and vegetables. The yoghurt is now the dessert, and the plate asks for real protein.

## v0.20.0

**Added**
- "Hoy", on a past day left empty: "Copiar las comidas del día anterior", to correct only what was different.
- "Historial", "Peso" and days long ago show everything ever logged. The page kept only the last 300 meals and weigh-ins, and older days looked empty. The rest is asked for the first time something older is looked at, so opening the app is as fast as before.
- A weight five kilos or more away from the ones near it is saved, but the message says so and offers "Corregir": it is nearly always a slip of the finger, and it bends the trend.

**Changed**
- "Gastas al día" no longer shows a made-up limit (1,200 or 5,500 kcal) when what is logged and how the weight moves do not fit together. It says that the data do not add up, and the calorie target does not use it.
- "Hoy" in the menu always opens today, also after looking at another day.

**Removed**
- `GET /api/insights/today`, `GET /api/food-intel/health` and `GET /api/strava/last`, which no screen used, and the module behind the first one.

## v0.19.0

**Added**
- A workout typed by hand and any weigh-in can be corrected: in "Entrenos" with "Corregir", in "Historial" and in "Peso" by tapping it. Until now the only way was to delete it and write it again. When the minutes change, estimated calories follow them; the figure of a watch stays. Workouts from Strava are corrected in Strava.
- "Semana": an activity of today or earlier that is not done has "Ya lo hice", which opens the workout with the planned day, sport and minutes already written.
- Your own recipes can be renamed, saved with other grams and deleted (with "Deshacer"). Until now they stayed for ever.
- The searches of "Recetas", "Menú", "Alimentos" and "Historial" find every word in any order ("yogur hacendado", "arroz pollo"), and recipes are also found by their ingredients.
- "Alimentos" can be ordered (most used, name, protein per kcal, fewest kcal, least sugar) and says how many there are. "Historial" can show only meals or only workouts, and only one month. When no recipe matches, one button clears the search and the filters.

**Changed**
- Reading a label no longer talks about "OCR", "cache" or field names in English: it says how reliable the reading is and which figure to look at on the package.

**Security**
- Behind a reverse proxy the app believed the first address of `X-Forwarded-For`, which the visitor writes: anyone could pass for a computer at home or dodge the limit of password attempts. It now reads the address added by the last trusted proxy. Only installs with `DPP_TRUSTED_PROXIES` were affected.
- A failed sign-in was counted after checking the password, so a burst of simultaneous attempts could go past the limit. Each attempt now counts before it is checked.

**Fixed**
- "Progreso" and "Objetivos" could write their error over the page opened meanwhile, and tapping two ranges quickly could leave the figures of the first one.
- "Despensa": editing a product while the list arrived from another device lost the change.
- Accessibility: a clearer focus outline, names for the grams of a recipe, the chosen range and food type announced, and larger folding titles. Camera problems are explained in Spanish.
- Saving a meal as a recipe with the name of one of the catalogue replaced that recipe and lost its steps. It now asks for another name.
- Without connection many buttons answered "Failed to fetch". They now say that there is no connection with the Raspberry.
- "Guardar entreno" with nothing written saved a workout of 0 minutes, and "Guardar peso" without a weight answered with a range. Both now say what is missing and go to that field.
- "Compartir" with the whole shopping list ticked shared an empty list.

## v0.18.0

**Fixed**
- "Apuntar" and "Peso" left open from one day to the next kept the date and the hour of the day before, while the meal header said "hoy". The empty forms are now drawn again on coming back, and the header reads the same fields that are saved.
- After midnight "Apuntar" offered "Desayuno". It is now "Cena" until five, with "Es la cena de ayer" to count it for the day that has just ended.

**Changed**
- The messages written by the server use the same plain words as the screens: "Gastas unas 1.900 kcal al día", "Tu peso baja", "Tu siguiente comida".

## v0.17.0

**Changed**
- One word for each thing: "Apuntar" (it was also "Registrar" and "Pesarme") and "Recetas" (it was also "Plantillas"). "Progreso" and "Peso" drop the technical terms: "Lo que comes", "Gastas al día", "Por la mañana" and "A otra hora".
- "Ajustes" is a short list of closed parts, each one saying what it holds now, instead of one long form.
- "Hoy" says "kcal te quedan", puts the buttons before the protein ideas and no longer shows two buttons to add a meal on an empty day. The repeat icon is now the word "Repetir".
- While a meal is written, "Apuntar" says what the day adds up to with it ("hoy llevas 1.240 de 2.000 kcal y 85 de 120 g de proteína") instead of a generic tip that asked for chicken in a snack. The figures follow the grams as they are typed.
- "Despensa" looks again at what is at home when the app comes back to the screen, so two phones do not work on different lists.

**Fixed**
- Changing the grams and tapping "Guardar comida" straight away did nothing: the button was redrawn under the finger.
- Adding to "Despensa" before it had finished loading could replace the whole list with that one food.
- A planned activity could take the workout of another sport that had its own plan that day, and that one was shown as missed.
- "Crear copia ahora" no longer drops goals typed and not saved yet.

## v0.16.0

**Changed**
- The dots of the week in "Hoy" follow the same rule as the label of the day: target with its share of sport, 85 to 110 %. Before, a day of sport could say "En objetivo" and show the dot of a bad day. Today gets no verdict until it is over, and each day is also told to screen readers.
- "Peso, composición y recuperación" writes dates and figures the Spanish way and explains itself in plain words, without a card for each reading the scale never gave.

**Fixed**
- "Días seguidos" and the share of complete days changed with the range chosen: the streak is now counted on all the meals, and days before the first meal ever are not counted as missed.
- The first week of "Resumen semanal" was cut by the range and showed less sport and fewer days than it had.
- The weekly rate in "Hoy" and "Peso" uses the last weigh-in of each day, like "Progreso".
- Past days no longer say "aún sin proteína hoy".

## v0.15.0

**Changed**
- "Me falta algo por apuntar" is kept on the server: the mark is the same on every device, also when made without coverage, and those days no longer count in the averages, the real expenditure or the target that follows it. Marks made on a device before this version are sent once.

**Fixed**
- "Progreso" counted today as a complete day as soon as it had two meals, which lowered the averages of energy, protein and macros until dinner.

## v0.14.1

**Fixed**
- "Hoy" suggested two different things for the same meal: the dish of the weekly menu and, further down, a full plate from the coach, also for a snack or on a past day. The coach now speaks only at lunch and dinner, with energy left for it and no dish in the menu.
- The shares of protein, carbohydrate and fat in "Progreso" always add up to 100 %.

## v0.14.0

**Added**
- The sign-in page can show the password, says "Entrando…" while it waits and sends a single attempt however many times it is pressed. After a mistake the password is selected, ready to type again.

**Changed**
- "Plantillas" on a phone: energy and protein share one column, so the names have room. An open recipe no longer repeats its own name.
- The weekly menu of the demo adds up to its target.

**Fixed**
- "Historial" on a phone: the repeat and delete buttons covered the end of the dish name.
- The type of weigh-in was cut off when adding a weight on a phone.
- "Progreso": long food names are shown whole.

## v0.13.1

**Added**
- "Progreso" says how the last week went against the one before in one sentence: energy, protein, sport and weight.

**Fixed**
- On a phone the weekly summary left the weight out. Now it fits, and sport is in minutes like in the rest of the app.
- The date picker of "Hoy" does not offer days that have not come yet.

## v0.13.0

**Added**
- "Historial" has a search: by dish, food, note or workout, with how many times and when was the last one.

**Improved**
- Nothing that is deleted asks first any more; everything offers "Deshacer" after. Now also foods (with their photo and their link to the meals), planned activities, the days of the written menu, and emptying or replacing the week.
- With the phone on its side, the bars take half the height, the filters start closed and nothing goes under the notch.
- The recipe filters fit in one row on tablets, and the foods of each meal use the whole width in "Historial".
- The browser tab says which page is open. Small links have room for a finger, and the date and the product search work better with a keyboard or a screen reader.
- On a wide tablet the menu is at the side, like on a computer. Before there was an empty column there and the bar at the bottom.
- Styles and functions that nothing used are gone.

**Fixed**
- A week that starts in one year and ends in the next shows the right year ("28 dic 2026 – 3 ene").
- "Hoy" left open past midnight changes to the new day by itself.

## v0.12.0

**Added**
- Light colours. In "Ajustes" each device can use dark (the usual), light, or whatever the device uses. The login page follows the same choice.

**Improved**
- "Ajustes" goes in blocks (you, your goal, calories, protein and oil), in plain words, and only shows the fields that the chosen way of calculating uses.
- Without a Strava account connected, its page shows the three steps to connect it instead of five empty states.
- The food form says "por cada 100 g" once, and the workout form asks if your exercise is missing.
- When a figure is out of range, the message calls it by the name it has on screen.
- The login page says when there is no connection, and the app can be installed from it: its security policy blocked the manifest.
- On the presentation page, the app replaces its picture without mixing both.

## v0.11.2

**Fixed**
- The Coach asked for cooked chickpeas, potatoes or bread "en seco". Each food now has its portion the way it is weighed.
- The minus sign was written in two ways. Numbers no longer separate from their unit at the end of a line.

**Improved**
- On the phone, the meals of "Tu día" have more room for their name.
- The calories in the food list line up in a column on wide screens, and the recipe filters fit in one row.
- "Ajustes" and "Progreso" use the same plain labels as the other screens.

## v0.11.1

**Added**
- A presentation page at https://odegaard12.github.io/Diet-Pro-Planner/ that shows the real app next to the text; the demo is now at /demo/. Its pictures come from the demo (`scripts/landing_shots.py`).
- After two weeks or more without meals or weights, "Hoy" says since when and offers to weigh in or log a meal; "Progreso" does the same when the chosen range is empty, instead of a page of dashes, and opens the older data in one tap.

**Improved**
- "Hoy" no longer repeats that it is today, that the day is in progress and that nothing is logged.
- The image follows the security patches of Python 3.15 and Debian; update with `docker compose build --pull`.
- The averages for weekdays and weekends moved from Deporte to the calorie block of "Progreso", where they belong.

## v0.11.0

Correct numbers, one rule for each thing, and calmer screens.

**Fixed**
- Changing the name of a food created a second one. It is now renamed, also in recipes and logged meals.
- The camera of the food form stayed on after closing it.
- The weight trend stayed almost 1 kg behind a steady loss. It is now a line fitted around each day, so the trend, the goal date and the weekly table match the scale.
- "Hoy", "Peso" and "Progreso" showed three different weekly rates. All of them now use the line through the last 28 days.
- An omelette ("tortilla") counted as sweets, and broccoli, tomato or salad did not count as vegetables. Sweets, vegetables and oil now have one shared rule.
- Protein advice used a fixed 130 g; it now follows the target in your profile.
- The Coach described a breakfast you had not eaten. It now only says what is recorded.
- With slow coverage, saving a meal, weight or food took you back to another screen even if you had already moved on; a double tap on "Guardar" could open the tab under the sheet.
- Having "Tomate frito" or "Pollo" at home counted as having tomatoes or chicken stock, short names ("Ajo", "Pan") never matched, and recipes ignored pantry changes until the next reload.
- Notes written by the user could be rewritten in the day analysis, and foods named "Chocolate" or "Huevos" were hidden from the lists.

- The Strava cache kept whole activities for ever, with the route and the start point. It now keeps six plain fields for 7 days at most, and the old file is cleaned at start-up.
- "Desconectar" kept a copy of the Strava token. It now revokes the permission at Strava, deletes tokens and cache, and offers to delete the imported workouts.
- Signing out left refused records and timers on the device, and said goodbye even when the server could not be reached.

**Added**
- A logged meal can be corrected: tap it in "Tu día" or in the history to change foods, grams, hour, date or name.
- Deleting a meal, workout or weight no longer asks: "Deshacer" brings it back exactly as it was (10 minutes). A restored Strava workout is imported normally again.
- Registrar starts with your usual meals for that time of day, one tap away, and understands "pollo 150" as 150 g.
- Menú → Semana: the app proposes the next 7 days from the recipes, close to your calories and protein, without repeating dishes and sharing ingredients. Every dish can be swapped, chosen from the list, resized or logged; "Hoy" shows the next one.
- Menú → Compra: the shopping list of those days without what you already have, grouped as in the shop, with quantities. It works without coverage, takes extra items, can be shared, and what you bought goes to the Pantry. The former menu is now "Menú escrito".
- Public demo with invented data: https://odegaard12.github.io/Diet-Pro-Planner/
- Ajustes → Privacidad: what is stored, the only cookie, what leaves the server and how to export or erase everything. It can also close the session on every device.
- "View on Strava" link in imported workouts.

**Improved**
- Despensa is one list by groups with "Hay / Poco / No" on each food. Every tap saves itself, the same box searches and adds, deleting can be undone, and changes made without connection are sent later.
- Progreso tells each figure once.
- Registrar is one short screen on phones: the meal, the list to add from and the total with "Guardar" always at hand. Date, hour, type and notes are folded and already filled in.
- "Pesarme" opens on "Hoy" without changing screen, and an afternoon weigh-in is a reference by default.
- Recipes show from the first screen: the filters are folded. A recipe can be completed with more foods before logging it.
- Foods open in their own sheet; an unknown barcode opens it with the code filled in, and deleting moved inside it.
- On phones the five sections of "Comidas" fit without cutting the last one, and the save bar no longer covers an empty form.
- Foods you eat most come first when logging a meal and in "Alimentos"; recipes with a photo come first among equals.
- The weight chart uses real dates, with values on touch. Chart labels no longer cover the data.
- History, Coach, pantry filters and backups use plain text and lines instead of pills, boxes and emoji. Weights always show one decimal.
- Example foods, templates and targets of a new installation are neutral.

**Removed**
- Old working notes (`reports/`), a one-off import script and the start-up renames of very old databases.

## v0.10.1

Reliability with bad coverage, expired sessions and more than one device.

**Fixed**
- A meal, weight or workout logged while earlier ones were being sent was dropped from the offline queue.
- A record saved just when the session had expired was lost. It is now queued and sent after signing in.
- "Hoy" failed with "HTTP 503" offline on a day without a saved copy. It is now worked out on the phone with the same rule as the server.
- An expired session at an access proxy in front of the app looked like a lost connection; it now goes to the sign-in page.
- Changing day quickly could leave the Coach on "Calculando…" for good.

**Improved**
- With very slow coverage the app opens from the saved copy after a few seconds, and says so when the data shown is not live.
- Tunnel errors (502, 504, 52x, 530), "too many requests" and requests that never answer wait in the queue.
- Coming back to the app sends what was waiting and refreshes "Hoy" with changes from other devices.
- Records refused by the server can be seen and cleared from "Hoy".

## v0.10.0

Full review of the server and the interface.

**Interface**
- Training is one plain table grouped by week, with the last 7 days summed up in one line. Tap a row for notes and delete.
- "Plan" is now "Week" (planned against done, one row per day) and the weekly meal plan is now "Menu": reading first, today on top, each day edited on its own.
- Forms open on demand in a native sheet (bottom sheet on phones) instead of sitting under long lists.
- Strava page: status and "Sync now" first; old imports and credentials are folded away.
- The app always opens on today, with a loading skeleton and no blank flash; refreshing no longer replays the entrance animation.
- A meal you are writing is kept when you visit another tab; searches and filters are kept too.
- Templates without a photo use the photo of their main ingredient only when it is really the same food; otherwise a neutral plate.
- Past days between 60 and 85 % of the target no longer read "on target"; the balance bar shows only what you ate.
- Double taps no longer save twice, dates use the local day, larger touch targets, accessible names, consistent thousands separator.

**Server**
- Strava: one importer. Activities are downloaded first and written afterwards; a rate limit keeps what was already fetched; a workout you delete is not imported again.
- Items of a saved meal keep their own macros; oil and protein limits come from your profile; one single rule picks the current weight.
- Uploaded photos are re-encoded without metadata; snapshots are written atomically; gzip responses; the TLS port no longer blocks on a slow handshake; request bodies are limited at the server.
- Unused code and styles removed.

## v0.9.9

- Today header on phones: the date has its own row and the status pill and "Mark incomplete" button sit below on one line each, instead of wrapping into two-line chips. The protein suggestions now list one food per line.

## v0.9.8

- Templates without their own photo now show the photo of their main ingredient (the one with most protein that has a photo) instead of a letter badge. Own photos still win.

## v0.9.6

- iPhone (Safari/WebKit) pass: timer buttons use the system font instead of a serif fallback, and the top bar on phones is opaque so scrolled text no longer shows through it. Checked in WebKit with an iPhone profile: no horizontal overflow on any tab and no field under 16 px (iOS would zoom the page).

## v0.9.5

- Kitchen timers in the new style: one solid bar flush above the bottom bar instead of floating rounded cards, hairline rows, 24 px countdown, 44 px buttons, long names wrap to two lines and "Ready!" is green.

## v0.9.4

- Open recipe sheet in the new style: readable verdict and rules, numbered steps separated by hairlines with a quiet outline timer button (one orange action per screen), ingredient rows with a 48 px gram field, aligned totals and a full-width "Save now" button.

## v0.9.3

- Recipes (Templates) and Foods in the new style: category filters are underline tabs that scroll sideways, the four filters are flat selects at 48 px, "Only healthy" has a 24 px checkbox, recipe names wrap instead of being cut, and kcal / protein sit in aligned right-hand columns.
- README recipe screenshots regenerated in the new design.

## v0.9.2

- Settings: the computed figures (base target, protein, basal metabolism, measured expenditure, weight/BMI) are label | value rows.
- README screenshots regenerated with demo data in the new design (Today, Your day, Foods, Training, Progress, History).

## v0.9.1

- Polish: Training and Progress figures are aligned lists, range selectors are underline tabs, the welcome guide shows only the next step, and the remaining boxes lose their rounded frames.

## v0.9.0

- Redesign for clarity and accessibility: flat layout with hairlines instead of cards, aligned rows, larger type (17 px base, 16 px inputs), higher-contrast secondary text, underline tabs.
- Bottom bar: solid, flush with the screen edge, 64 px tall, icon plus label, active section marked with a line and `aria-current`.
- Today: one big number, an aligned list of figures, the next meal as plain text.
## v0.8.5

- Touch targets: every button, tab and chip is now at least 44 px tall (it was 32-40 px in Today, Meals, Training, Progress and Settings), measured on a 390 px phone with 0 controls under 44 px left in the tabs.
- Foods without a photo show a quiet plate placeholder instead of a gap, so the list stays aligned and nothing looks broken.

## v0.8.4

- Login page declares the apple-touch-icon and the manifest, so "Add to Home Screen" on iPhone shows the icon when the page that is open is the login. (Behind Cloudflare Access the icon paths must also be reachable without a session.)

## v0.8.3

- Data review: a label whose kcal differ more than 25 kcal from its macros is now flagged (threshold was 40). Docs: README describes the recipe filters and shows new screenshots (demo data).

## v0.8.2

- Fix: only pure oil counts as oil. "Sardinas en aceite" and "Atún en aceite" were added to the oil total, which raised a false "aceite alto" warning (app.js, dashboard model, insights, Food Intelligence, recipe verdict). New tests.
- Offline: on the first visit the scripts, styles and `/api/state` were loaded before the service worker took control and were not cached, so going offline right after showed a bare page. They are now requested again through the worker as soon as it controls the page. Checked in Chrome: one visit, server off, reload: styled app with all recipes and photos.
- New `dpp_fill_photos.py`: downloads missing product photos from Open Food Facts for foods with a barcode (dry run by default, polite pause, never overwrites). Foods page credits Open Food Facts (photos CC BY-SA, data ODbL).

## v0.8.1

- Recipes list: filter by time, difficulty, what is at home (from the Pantry page and foods marked as bought; salt, water and spices always count), and "Solo sanas"; sort by recommended, fastest, protein per kcal or fewest kcal.
- Each recipe shows time, difficulty and what is missing, plus a "Sana" verdict from stated rules per serving (kcal, protein, sugar, salt, oil); opening a recipe lists the rules it fails.
- New `static/js/features/recipe-info.js` with a Node test (`tests/js/recipe-info.test.js`).

## v0.8.0

- Recipes: 184 built-in recipes now carry a step-by-step guide (servings, time, difficulty, numbered steps, tip, and whether grams are raw or cooked). Steps that mention minutes get a "Temporizador" button; timers keep running offline, survive a reload and beep/vibrate when done.
- Photos: recipes and foods can have a photo (upload from the phone camera or gallery; foods can also take the Open Food Facts picture). Photos are re-encoded to JPEG without EXIF, stored under `data/photos/` (not in the repo, not in the backups: documented) and served only to a logged-in session; the service worker caches them for offline use.
- Honesty: Hoy shows "Te pasas / En curso / Día incompleto / En objetivo"; kcal estimated from Strava carry "≈"; the rhythm of weight loss is a least-squares slope over 28 days and needs at least 4 weigh-ins over 10 days, otherwise it says it is calibrating; a day can be marked incomplete. Each food shows where its numbers come from (label, approximate average, or yours).
- Navigation: Hoy has "Qué comer ahora" with what is left of kcal and protein, and the tiles link to their pages.
- Importer `dpp_import_book.py`: loads recipes from a private folder (never in the repo) with their source (publisher, title, year, link, page) and the book's own kcal next to the calculated one, which the recipe card shows. Reviewed recipes only; safe to run twice.
- Tests: new `tests/test_photos.py` and `tests/test_import_book.py`; recipe guide tests.

## v0.7.8

- Security: when a request arrives over HTTPS (the optional port 8443), the session cookie now carries `Secure` and the response sends HSTS. Plain HTTP on 8099 is unchanged, so both ports keep working; the flag is decided per request.
- New test `tests/test_https_cookie.py` covers both cases.

## v0.7.7

- Internal refactor, no behaviour change: `app.py` shrank from about 3,400 to about 1,000 lines by moving helpers into `dpp_ocr.py` (label OCR), `dpp_strava_legacy.py` (legacy Strava helpers and auto-sync), `dpp_state.py` (DB helpers, schema/seed, state building and the `/api/state` sanitizer), `dpp_insights.py` (dashboard insights) and `dpp_nutrition.py` (Food Intelligence).
- Routes and endpoint names stay in `app.py`; every moved name is re-exported there, so `legacy.<name>` users and tests keep working.
- The served URL map and the endpoint list are pinned by a new test (`tests/test_route_map.py`).

## v0.7.6

- Internal refactor, no behaviour change: the Food Intelligence and BioCharge corrections are now a pure function module (`dpp_food_intel_rules.py`) called by the endpoints themselves instead of an `after_request` hook that re-parsed and re-serialised the JSON.
- Removed the hook registration (and its silent `except Exception`); `dpp_food_intel_truth_patch.py` is now only an alias for the old import path.
- Added unit tests for the rules without Flask.

## v0.7.5

- `/api/state` loads the items of all returned meals with a single query instead of one per meal (same output, pinned by a new snapshot test).
- Strava duplicate detection is exact: an `external_id` match is preferred, and legacy rows without it are matched by the parsed `id=<number>` token, so id 1000001 no longer matches 10000012 or a manual note that merely contains similar text.
- Added tests for the MET/kcal workout estimate (formula, default MET for unknown sports, TrailRun behaviour).

## v0.7.4

- Offline queue is idempotent: every queued meal, weight or workout carries a `client_id` (migration 12 adds the column and a partial unique index), so a POST whose response was lost is no longer duplicated when the phone retries.
- Offline queue: rejected (4xx) records are no longer dropped silently; they move to `dppQueueFailed` in localStorage and a toast reports how many and why. 401 keeps them queued.
- Expired session (401) also purges the service worker caches (`dpp-*`), never the pending send queue. Fixed the service worker header comment about queued writes.
- Fixed the legacy Strava sync counting every change of the connection as imported (now uses the per-statement row count).
## v0.7.3

- Optional HTTPS port (`DPP_TLS_CERT`, `DPP_TLS_KEY`, `DPP_TLS_PORT`, default 8443): with a certificate the phone activates the service worker, so the installed app opens offline and queued meals, weights and workouts are sent when the server is reachable again.

## v0.7.2 — 33 more recipes

- 33 more built-in recipes (135 in total: 24 breakfasts, 44 lunches, 30 dinners, 17 snacks, 13 desserts and 7 for sport), all with ingredients from the catalog. Migration 11 adds only the names that do not exist yet, so your own templates stay untouched.
- Dia, Eroski, Alcampo and Consum products are still pending: Open Food Facts keeps answering 503 for them (the full data dump is 13 GB, so it is not an option).

## v0.7.1 — More Milbona (Lidl) products

- 48 more Milbona (Lidl) products with barcode and label values from Open Food Facts (ODbL), after cleaning the names: about 540 supermarket products in total. Migration 10 adds only what is missing, so the rest of the catalog is untouched.
- Dia, Eroski, Alcampo and Consum are still pending: Open Food Facts answered 503 for them.

## v0.7.0 — Recipes and more ingredients

- 102 built-in recipes (18 breakfasts, 34 lunches, 22 dinners, 13 snacks, 10 desserts and 5 for sport) with their ingredients in grams from the catalog and a short method. They are templates: load one in Registrar or open it in Plantillas, change the grams and save in two taps. Your own templates are never touched.
- Plantillas is now a searchable list with filters (Mis plantillas, Desayuno, Comida, Cena, Merienda, Postre, Deporte) and compact rows with kcal and protein; Registrar groups the template picker by type.
- 89 more everyday ingredients in the generic catalog (meat, fish, eggs, dairy, pasta and rice, vegetables, fruit, oils, sauces, drinks): 149 in total, all consistent with the data review.
- 209 more own-brand products from Carrefour and Mercadona (Hacendado), 492 supermarket products in total (Open Food Facts, ODbL). Migration 10 adds only what is missing.
- Fix: the old start-up renames in `app.py` (for example "Champiñones" to "Champiñones laminados") crashed the app if the new name already existed. They now skip the rename in that case, with a regression test.

## v0.6.1 — Fewer false alarms in the data review

- The workout check no longer flags a long real ride (found on real data: 577 min and 6848 kcal is plausible): it now warns only above 15 hours, 10000 kcal or 30 kcal per minute.

## v0.6.0 — Data review

- New 'Revisión de datos' card in Ajustes (`GET /api/data-audit`): a read-only check that finds likely typos and broken references and says where to fix each one. It looks for foods whose macros exceed 100 g per 100 g or do not match their calories, weights that look like a typo (one day far from its neighbours) or jump more than 3 kg in 3 days, absurd portions (over 2 kg) and days over 6000 kcal, duplicated or future-dated meals, extreme workouts, templates whose foods no longer exist, and a missing or old backup. Nothing is changed automatically.
- Plan semanal highlights today's day when the day is named after a weekday ('Lunes', 'Lunes · HIIT').
- Tests for every check, for the capped examples and for the endpoint (login required).

## v0.5.5 — First-run guide and clearer empty states

- 'Hoy' shows a three-step guide on a new install (about you, first weight, first meal): each step ticks itself off, the next one has a button, it can be hidden, and it never appears for someone who already logs meals.
- Deporte opens with the add-workout form when there are no workouts yet, and says so instead of showing an empty list.
- Despensa hides the four zero counters until there is something to count.

## v0.5.4 — Carrefour, Dia and Alcampo

- 116 more own-brand products from Carrefour, Dia and Alcampo (283 supermarket products in total across seven chains), with barcode and label values from Open Food Facts (ODbL). Migration 9 adds them only where the barcode or name is new.
- Keyboard: the rows in Alimentos open for editing with Enter or Space (and Enter on the delete button still only deletes); visible focus ring.

## v0.5.3 — Image and deployment hardening

- OCR preprocessing no longer scales a very narrow image to billions of pixels (out-of-memory): upscaling is capped at 4x and the result at 16 megapixels; the file is closed after reading.
- Photo uploads are validated before anything is written to disk (a fake image never reaches `uploads/`).
- `docker-compose.yml`: the published port can be bound to one address with `DPP_BIND` (default unchanged), and the container has a 768 MB memory cap.
- Dependencies are pinned with hashes: edit `requirements.in`, compile `requirements.txt` with `pip-compile --generate-hashes`, and the Docker build installs it with `--require-hashes`.
- Dependabot also watches the GitHub Actions versions.
- New tests for the image limits.

## v0.5.2 — Offline queue hardening

- The offline queue lives in its own `apiQueued()` and accepts only meals, weights and workouts (anything else is rejected); the general `api()` never touches `localStorage`. Fixes the CodeQL alert `js/clear-text-storage-of-sensitive-data` (the Strava client secret could never reach the queue, now the code shows it).
- Signing out now warns when records are still unsent and clears the queue (before, they stayed on the device).
- The 10 `py/stack-trace-exposure` alerts are dismissed as false positives: those responses already go through `public_error()`, which hides library and internal errors (covered by `test_public_error_hides_library_details`).
- Reviewed the Bandit-style findings (`ruff --select S`): SQL identifiers are quoted or allow-listed and values are parametrized; nothing to change.

## v0.5.1 — Barcode in Registrar

- Registrar adds a product by barcode: type or paste the digits (8 to 14) in the search box and tap 'Añadir producto con el código…'. It looks in your catalog first and then in Open Food Facts, saves the product and adds it to the meal. Works on any phone.
- 'Escanear código' (camera) shows up only where the browser allows it (BarcodeDetector over https or localhost).
- A product from Open Food Facts never overwrites one of yours: if the name is taken by a food with another barcode, the brand is appended to the name. Incomplete data opens the Alimentos form to review first.
- Ajustes: removed the long headline box, one line of context instead.

## v0.5.0 — History by day

- Historial is one timeline grouped by day ('Hoy', 'Ayer', 'lun 19 oct') with the day's kcal, protein and workout burn; meals and workouts interleaved by time; older days load on demand.
- Friendly dates everywhere instead of ISO (workout cards, weight history, progress table, weekly activity plan range).
- 'Tu día' has an inline '+ Comida' shortcut (no floating button).
- Ajustes actions (Ayuda, Exportar datos, Salir) are real buttons instead of tab-like links.
- Removed the old meal/workout history cards and the duplicated renderer.

## v0.4.0 — Calmer screens, cleaner catalog

- Deporte opens on your history (week totals, then workouts); adding a workout or exercise type is folded under '+ Entreno'. Dates read 'lun, 19 oct' and empty metrics (0 km) are hidden.
- Plan semanal: one short header with the day counts, two main actions (save, add day) and the rest under 'Más opciones'; JSON import is folded away.
- One icon style: card titles no longer start with emoji (status icons stay).
- Supermarket catalog cleanup (migration 8): readable names, no foreign-language rows (about 167 products); products you already use in meals, templates or plans are never renamed or removed. Brand suffix is hidden in the list where the brand is already shown.
- README: navigation table and fresh screenshots (Hoy, Tu día, Alimentos, Deporte, Progreso).

## v0.3.9 — Spanish supermarket products, simpler food list

- 200 own-brand products from Mercadona (Hacendado), Eroski, Consum and Lidl (Milbona), with barcode and label values from Open Food Facts (ODbL). Added by migration 7 only when the barcode or name is new.
- Alimentos is search-first like the big apps: search box and '+ Nuevo' on top, filters Todos / Míos / Supermercado / Genéricos, compact rows (kcal and protein); tap a row to edit.
- The create/edit form is folded away until needed; removed the static 'Tres formas de añadir' box.

## v0.3.8 — Five sections with tabs

- Navigation reduced to five sections, identical on desktop and phone: Hoy, Comidas, Deporte, Progreso, Ajustes.
- Pages inside a section are tabs at the top of the view (Comidas: Registrar, Plantillas, Alimentos, Despensa, Plan semanal; Deporte: Entrenos, Plan, Strava; Progreso: Tendencias, Peso, Historial).
- Removed the phone 'Más' sheet and duplicate header buttons; Ayuda, Exportar datos and Salir now live in Ajustes.

## v0.3.7 — Clearer menus

- One menu structure for the desktop sidebar and the phone 'Más' sheet, grouped into Comida, Deporte, Datos and App.
- Clearer names: Hoy, Comidas, Entrenos, Plan de comidas, Strava, Objetivos y ajustes; page titles match the menu.
- Removed menu subtitles and the static 'Regla de hoy' box; the day heading shows the date instead of repeating 'Hoy'.

## v0.3.6 — Generic food catalog

- 60 generic foods (meat, fish, dairy, cereals, legumes, vegetables, fruit, nuts) with approximate per-100 g values, added by migration 6 only where the name does not exist yet; your own foods are never touched.
- Activity plan validation errors return a fixed message (CodeQL).

## v0.3.5 — Offline queue

- Meals, weights and workouts saved without connection wait on the phone and are sent in order as soon as the Raspberry is reachable (on reconnect or next app start). The Resumen shows how many are pending.

## v0.3.4 — README with screenshots

- New README: logo, phone screenshots (demo data), features, quick start, configuration, privacy and security in short.
- API reference moved to docs/API.md, release history to CHANGELOG.md, security details to docs/security.md.

## v0.3.3 — Simpler app icon

- New app icon: one symbol (a leaf inside an orange progress ring) in the dark theme colours, readable at home-screen size. The old one packed a letter, scale, bike, salad, chart and pulse line.
- Removed the unused 1.4 MB `static/app-icon.png`.

## v0.3.2 — Works offline

- Service worker (network first): online you always get the latest version; without connection the app opens with the last data seen on the device (read-only). Writes are never cached. Logging out clears the offline copy.
- Every form control has an accessible name.

## v0.3.1 — Web app polish and motion

- Installed app: dark splash and theme colours, portrait, home-screen shortcuts (Registrar comida, Registrar peso, Progreso).
- Short animations (cards rise in, balance and chart bars grow, weight line draws, count-up on the daily balance, press feedback); all off with reduced motion.
- Form labels linked to their fields (tap the label to focus; better VoiceOver); small text fixes.

## v0.3.0 — Sporty dark redesign

- One dark theme with an orange accent across the whole app (chosen from three mockups).
- New Resumen: week strip with a dot per logged day, big daily balance (kcal left, intake split by meal, workout), four tiles with mini charts (protein 7 days, weight trend, sport 7 days, weekly rate) and the day as a timeline ending with the Coach.
- Line icons in the bottom bar; login restyled to match.

## v0.2.1 — Bottom bar docked on iPhone

- The mobile bottom navigation sits on the screen edge, with the home-indicator area inside the bar instead of floating ~40 px above it.

## v0.2.0 — New design system and real login

- One design system (`static/css/base.css` + `pages.css`) replaces nine stylesheet layers; automatic dark mode; consistent desktop and mobile layouts.
- New Resumen: today's calories, protein, workout and weight with progress, Coach in its own card, empty states that say what to do.
- Phone-first layout: compact sticky app bar, day switcher, bottom navigation with Ayuda / Exportar / Salir in "Más", short forms (weight in one row), paginated long lists, no input auto-zoom on iOS and pinch-zoom everywhere; restyled login.
- Optional username + password login (scrypt), server-side sessions with real logout and expiry, CSRF checks on cookie writes; the token keeps working.
- Docker: no secrets or data in the image (`.dockerignore`), runs as an unprivileged user on a read-only filesystem.
- Stricter input validation (400 instead of 500), request size limit, real image type check on uploads, CSV formula escaping, no internal errors or paths in API responses.

## v0.1.1 — Privacy and repository hygiene

- Clean public history: one commit, tag and release per version, without personal data.
- `scripts/check_repo_privacy.py` (CI) now also blocks private IP addresses, home-directory paths and Strava activity ids in tracked files.
- The Food Intelligence audit writes to `data/reports/` (git-ignored) instead of `reports/`.
- Removed one-off deployment and inspection scripts.

## v0.1.0 — Pro core

- Progreso page with trend weight, real rate, adaptive TDEE, adherence and patterns.
- Objetivos page: editable goals replace hard-coded personal values.
- Versioned migrations, automatic and daily backups, SQLite download and CSV exports.
- Open Food Facts barcode/name search; optional AI coach and AI label reading (BYOK).
- Food search restored, pantry-aware Smart Coach, repeat meals, lighter and safer frontend.
- Login, OAuth, upload and header hardening; isolated tests.

## Security hardening for private self-hosting (shipped in v0.1.0)

- Auth-required access for `/api/*` and `/uploads/*`.
- Local login screen for the browser UI plus bearer-token support for API clients.
- Safer local-network checks that ignore forged forwarding headers by default.
- Strava `client_secret` removed from disk-backed integration storage.
- Upload path validation tightened without exposing local files.

## v0.0.20 — Planned versus real activity

- Weekly planned-versus-real activity view.
- Automatic matching with Strava and manual workouts.
- Activity status, adherence and weekly volume summaries.
- Duplicate Strava-session suppression.
- CI, Docker smoke tests and privacy guardrails.

## v0.0.19 — Editable pantry and practical Coach actions

- Editable pantry from the web.
- Availability, stock, categories, priorities and notes.
- **No tengo esto** and **Dame otra comida**.
- Complete pantry-aware alternatives with solid-protein preference.

## v0.0.18 — Strava stability and web settings

- Private Strava configuration from the web.
- Stable preview/import flow with fewer API requests.
- Local detail cache, concurrency protection and rate-limit diagnostics.
- Protected recent-window auto-sync.

## v0.0.17 — Smart Coach + Pantry foundation

- Smart Coach endpoint and dashboard integration.
- Local pantry foundation.
- BYOK policy for future AI providers.
- Local fallback mode without external AI.

## v0.0.16 — Weight and Body Composition 2.0

- Standalone `/weight-2` page.
- `/api/body-trends` endpoint.
- Weight, composition and recovery trend cards.

## v0.0.15.1 — Mobile dashboard rescue and Food Intelligence truth

- Mobile dashboard rescue and fixed navigation.
- Food Intelligence truth normalization.
- BioCharge / Hybrid Charge aliases.

## Previous releases

v0.0.15, v0.0.14.2, v0.0.14.1, v0.0.14, v0.0.13, v0.0.12, v0.0.11, v0.0.10, v0.0.9, v0.0.8, v0.0.7, v0.0.6, v0.0.5, v0.0.4, v0.0.3, v0.0.2 and v0.0.1.
