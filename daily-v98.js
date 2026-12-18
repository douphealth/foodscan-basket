/* FoodScan 100 · Daily check-in on Home (real portions and reference amounts, the last 7 days, a swap list), a data check on every product page (with where the grade
 * comes from and the shopper's own label numbers), My Lens, a 3-product compare tray and a local backup.
 * Local-first: everything stays in this browser's localStorage, no tracking, no network. English and Greek.
 * Logic (and what was checked) lives in daily-v98-core.mjs; this file only draws it.
 * Uses the same engine module as the app (domain-v111.mjs), so grades match and the app's own translated messages are reused. */
import { assessGrade, dataQuality, validBarcode, ns23Kinds } from './assets/domain-v111.mjs';
import { confirmedBasis, sugarScale, SUGAR_SOURCE, MAX_COMPARE, LENSES, num, r1, auditProduct, lensVerdict, computeStreak, parseBackup, BACKUP_KEY, gtin14, presetsFor, logEntry, dayIntake, LIMITS, progress, parseAmount, rememberPortion, AMOUNT_MIN, AMOUNT_MAX, labelCode, mergeLabel, provenance, weekPulse, listAdd, listRemove, gradeGain, listSummary, gtinCheckOk, weekReady, newestDailyRecord, compareMetricBest, equalAmountDifference, createRevisionTracker, createSnapshotIndex, priorityUpgrade, canWarmReport } from './daily-v98-core.mjs';
import { detectMarket, setMarket, marketName, marketFlag, marketsSorted, dismissSuggestion } from './prices/market-v83.mjs';
import { mountStudioHome, mountStudioSearch, enhanceStudioScanner } from './foodscan-studio-v1.mjs';
import { TRACK_KEY, validSwaps, untrackSwap, markSwapped, occurrence, occurrenceDelta, planDay, impactWindow, swapStreak, yearPace, changeTone } from './swap-tracker-core-v1.mjs';
import { REFERENCE_INTAKE, sugarCubes } from './swap-impact-core-v1.mjs';

const LENS_KEY = 'foodscan:lens:v98';
const DAILY_KEY = 'foodscan:daily:v98';
const COMPARE_KEY = 'foodscan:compare:v98';
const PORTION_KEY = 'foodscan:portion:v99';   // the last amount of each food, by GTIN-14
const LIST_KEY = 'foodscan:list:v100';        // the swap list: healthier products to buy instead

const TX = {
  en: {
    hubEye: 'Daily check-in · Private on this device',
    hubTitle: 'Your everyday kitchen hub',
    hubSub: 'Log portions and see your nutrient totals for today.',
    todayItems: 'Logged today',
    streak: 'Streak', streakDays: n => (n === 1 ? '1 day' : `${n} days`),
    pantry: 'Saved foods', pantrySub: ab => `${ab} graded A or B`,
    ring: { sugars: 'Total sugars', salt: 'Salt', kcal: 'Energy', sat: 'Saturated fat' }, ofMax: (lim, u) => `of ${lim} ${u}`,
    summary: (n, saved, ab) => `${n} logged today` + (saved ? ` · ${saved} saved, ${ab} graded A or B` : ''),
    quickLogLabel: 'Tap a recent food, then how much you had:',
    aboutLimits: 'About these limits', intakeTitle: 'Today’s totals', intakeNone: 'Nothing logged with an amount yet today. Tap a food below, then an amount.',
    sugarsToday: 'Sugars today', saltToday: 'Salt today', kcalToday: 'Energy today', satToday: 'Saturated fat today',
    ofLimit: (v, lim, u) => `${v} ${u} of ${lim} ${u}`, ofKcal: (v, lim) => `${v.toLocaleString('en')} of ${lim.toLocaleString('en')} kcal`,
    whoSugars: 'The label shows total sugars, including naturally occurring sugars. The WHO guideline is for free sugars, so no daily percentage is shown here.',
    whoSalt: 'WHO: under 5 g salt a day.', refKcal: 'The EU label reference is 2,000 kcal a day. Your own need differs.', whoSat: 'WHO: saturated fat under 10 % of energy (about 22 g on 2,000 kcal).',
    state: { ok: 'within the limit', near: 'close to the limit', over: 'over the limit' }, nut: { sugars: 'sugars', salt: 'salt', kcal: 'energy', sat: 'saturated fat' },
    lowerBound: (k, n) => `At least this much: ${n} food${n === 1 ? '' : 's'} you logged do${n === 1 ? 'es' : ''} not report ${k}.`,
    uncounted: n => `${n} earlier check-in${n === 1 ? ' has' : 's have'} no amount and ${n === 1 ? 'is' : 'are'} not counted.`,
    todayList: 'Logged today', removeItem: name => `Remove “${name}”`, removedMsg: name => `Removed “${name}”.`, noAmount: 'no amount',
    pickTitle: name => `How much of “${name}”?`, sameAsLast: label => `Same as last time · ${label}`,
    customLabel: u => `Other amount (${u})`, customHint: `from ${AMOUNT_MIN} to ${AMOUNT_MAX.toLocaleString('en')}`, logIt: 'Log', cancel: 'Cancel',
    badAmount: `Enter an amount from ${AMOUNT_MIN} to ${AMOUNT_MAX.toLocaleString('en')}.`,
    loggedAmount: (name, label) => `Logged ${label} of “${name}” for today.`,
    portion: { serving: (a, u) => `1 serving (${a} ${u})`, pack: (a, u) => `Whole pack (${a} ${u})`, unit: (a, u) => `1 unit (${a} ${u})`, g: (a, u) => `${a} ${u}`, glass: a => `1 glass (${a} ml)`, cup: a => `1 cup (${a} ml)`, can: a => `1 can (${a} ml)`, bottle: a => `1 bottle (${a} ml)`, custom: (a, u) => `${a} ${u}` },
    quickLogEmpty: 'Open or save a food to unlock one-tap check-ins.',
    loggedMsg: name => `Logged “${name}” for today.`,
    more: 'My Lens and backup',
    lensLabel: 'My Lens: show what matters to you on every product (EU nutrition-claim thresholds):',
    backupExport: 'Export backup', backupImport: 'Restore backup',
    backupDone: 'Backup file downloaded. It holds only this device’s data.',
    restoreDone: n => `Restored ${n} items. Reloading…`,
    restoreBad: 'That file is not a valid FoodScan backup.',
    trustEye: 'Data check',
    confHigh: 'Numbers add up', confMed: 'Check the details', confLow: 'Needs checking',
    confHighDesc: 'The label numbers do not contradict each other. They come from a community database and are not laboratory-verified.',
    confMedDesc: 'Nothing is proven wrong, but something limits how far you can rely on this record. Check the pack.',
    confLowDesc: 'This record contradicts itself. Trust the pack over this record.',
    energyOk: (r, e) => `Energy fits the macros (${r} kcal reported, about ${e} kcal from carbs, protein, fat and fibre).`,
    energyHigh: (r, e) => `Reported energy (${r} kcal) is higher than carbs, protein and fat explain (about ${e} kcal). A value may be missing or wrong. Check the pack.`,
    energyLow: (r, e) => `Reported energy (${r} kcal) is lower than the macros suggest (about ${e} kcal). Rounding or a wrong value can cause this. Check the pack.`,
    skipAlcohol: 'Energy is not checked for alcoholic drinks: alcohol adds energy the macros do not show.',
    skipPolyols: 'Energy is not checked because sugar alcohols (polyols) are listed.',
    compLabel: (h, t) => `Label completeness: ${h} of ${t} key fields`,
    fields: { kcal: 'energy', sugars: 'sugars', 'sat. fat': 'saturated fat', salt: 'salt', protein: 'protein', fibre: 'fibre', ingredients: 'ingredients', NOVA: 'NOVA group' },
    missingList: list => `Missing: ${list.join(', ')}.`,
    ctxSugar: (g, tsp, u) => `${g} g sugars in 100 ${u}, about ${tsp} tsp`,
    ctxSalt: (g, pct, u) => `${g} g salt in 100 ${u}: ${pct}% of the WHO limit of 5 g a day`,
    ctxNova: n => `Processing: NOVA ${n} (${['', 'unprocessed or minimally processed', 'culinary ingredient', 'processed', 'ultra-processed'][n] || ''})`,
    hadToday: '+ Had today', hadTodayDone: 'Logged today ✓ · add more',
    pinCompare: 'Pin to compare', pinnedCompare: 'Pinned ✓',
    trayCount: n => `Compare (${n}/${MAX_COMPARE})`, trayOpen: 'Compare now', trayClear: 'Clear',
    cmpTitle: 'Side-by-side compare',
    cmpSub: 'Values per 100 g or 100 ml from your records; a drink and a food are not on the same basis. Always check allergens on the pack.',
    cmpClose: 'Close', cmpRemove: 'Remove', colMetric: 'Metric',
    mGrade: 'Grade', mNova: 'NOVA', mKcal: 'Energy (kcal)', mSugar: 'Sugars g (tsp)', mProt: 'Protein (g)', mFiber: 'Fibre (g)', mSalt: 'Salt (g)', mLens: 'My Lens',
    allergyNote: 'Ingredient checks are never medical allergy clearance: always read the pack.',
    welcomeSub: 'Scan or open a food to start your check-in. New phone? Restore your backup and set My Lens below.',
    perBasis: { g: 'per 100 g', ml: 'per 100 ml' },
    mixedBasis: 'These products are not on the same basis (per 100 g and per 100 ml), so no column is marked best.',
    priorityTitle: 'A match for your priorities', priorityFrom: 'From your recent scans and saved foods. Not a store-stock check; confirm the package, especially allergens.', priorityCompare: 'Compare both products',
    srcLabel: 'Grade source', sourceUpdated: 'Database record updated', unknownDate: 'Date not provided', compareUncertain: 'Some records have an uncertain basis or limited evidence. No nutrient winner is highlighted.', equalSwap: (value, unit) => `At equal 100 ${unit} amounts: ${value} g less sugar in the lower-sugar product. Not an intake estimate.`,
    src: { published: 'Published Nutri-Score', calculated: 'Calculated from the record', similar: 'Estimated from similar products', label: 'Your label photo', none: 'No grade on record' },
    srcTip: {
      published: 'The grade published with the record (Open Food Facts). FoodScan checks it against the numbers.',
      calculated: 'The record has no usable published grade, so FoodScan calculated it with the Nutri-Score 2023 rules from the record’s own numbers.',
      similar: 'The record has no numbers of its own: this is the range of similar products, not a calculation for this one.',
      label: 'Calculated from the label numbers you entered or confirmed on this device.',
      none: 'Neither a published grade nor enough numbers to calculate one.'
    },
    labelNote: 'Numbers you entered from the label replace the database values here, in your check-in and in the compare tray.',
    confHighLabel: 'The label numbers do not contradict each other. Where you gave a number from your own label, it replaces the database value; the rest comes from a community database.',
    weekTitle: 'Last 7 days', weekLogged: n => `${n} of 7 days logged`, weekAvgSugar: v => `average sugars ${v} g a day`, weekAvgSalt: v => `average salt ${v} g a day`,
    weekOver: n => `${n} day${n === 1 ? '' : 's'} above the salt reference`,
    weekOnly: 'Averages use only days with amounts, and a food that does not report a nutrient adds nothing to it, so they can be low. One heavy day is a bar, not a failure.',
    weekBars: 'total sugars relative to the highest logged day', weekAbout: 'About these averages',
    listBest: (name, a, b) => `Biggest swap win: ${name} (${a} → ${b})`,
    listTitle: 'Swap list', listSub: 'Healthier products to buy next time, with the lowest current recorded price (daily data). Nothing is estimated.',
    listAdd: '+ Swap list', listOn: 'On swap list ✓', listAddedMsg: n => `Added “${n}” to your swap list.`, listRemovedMsg: n => `Removed “${n}” from your swap list.`, listRemove: n => `Remove “${n}” from the swap list`,
    listInstead: (n, g) => `instead of ${n}${g ? ` (${g})` : ''}`, listMore: n => `and ${n} more`,
    listCount: n => `${n} swap${n === 1 ? '' : 's'}`, listGain: (i, n, g) => `${i} of ${n} graded swaps improve the grade (+${g} steps in total)`,
    listTotal: (v, k, n) => `${v} at current recorded prices for ${k} of ${n}`, listCheaper: n => `cheaper per kg or litre than what you scanned: ${n}`, listDearer: n => `dearer per kg or litre: ${n}`,
    listNoPrice: 'no recorded price', listOlder: 'older price',
    locLabel: 'Prices and portions for', locChange: 'Change country', locAuto: 'Automatic (follow my location)', locPick: 'Choose a country…',
    locSrc: { choice: 'your choice', profile: 'your choice', network: 'from your connection', device: "from your phone's clock", language: 'a guess from your language' },
    locUnknownTitle: 'Where are you shopping?',
    locUnknownSub: 'FoodScan could not tell which country you are in, so it shows no prices. Choose your country for local, dated prices and the drink sizes people use there.',
    locSuggest: (to, from) => `Your phone's clock says you are in ${to}, but your connection says ${from}. Which should FoodScan use?`,
    locUse: n => `Use ${n}`, locKeep: n => `Keep ${n}`, locSaved: n => `Now showing prices and portions for ${n}.`
  },
  el: {
    hubEye: 'Καθημερινό τσεκάρισμα · Ιδιωτικό στη συσκευή σου',
    hubTitle: 'Το καθημερινό σου κέντρο κουζίνας',
    hubSub: 'Κατέγραψε μερίδες και δες τα σημερινά σύνολα.',
    todayItems: 'Καταγράφηκαν σήμερα',
    streak: 'Σερί', streakDays: n => (n === 1 ? '1 ημέρα' : `${n} ημέρες`),
    pantry: 'Αποθηκευμένα τρόφιμα', pantrySub: ab => `${ab} με βαθμό A ή B`,
    ring: { sugars: 'Συνολικά σάκχαρα', salt: 'Αλάτι', kcal: 'Ενέργεια', sat: 'Κορεσμένα λιπαρά' }, ofMax: (lim, u) => `από ${lim} ${u}`,
    summary: (n, saved, ab) => `${n === 1 ? '1 καταγραφή' : `${n} καταγραφές`} σήμερα` + (saved ? ` · ${saved} αποθηκευμένα, ${ab} με βαθμό A ή B` : ''),
    quickLogLabel: 'Πάτα ένα πρόσφατο τρόφιμο και μετά πόσο έφαγες:',
    aboutLimits: 'Για αυτά τα όρια', intakeTitle: 'Σημερινά σύνολα', intakeNone: 'Δεν έχει καταγραφεί ακόμη τίποτα με ποσότητα σήμερα. Πάτα ένα τρόφιμο και μετά μια ποσότητα.',
    sugarsToday: 'Σάκχαρα σήμερα', saltToday: 'Αλάτι σήμερα', kcalToday: 'Ενέργεια σήμερα', satToday: 'Κορεσμένα λιπαρά σήμερα',
    ofLimit: (v, lim, u) => `${String(v).replace('.', ',')} ${u} από ${lim} ${u}`, ofKcal: (v, lim) => `${v.toLocaleString('el')} από ${lim.toLocaleString('el')} kcal`,
    whoSugars: 'ΠΟΥ: ελεύθερα σάκχαρα, όχι συνολικά. Η ετικέτα περιλαμβάνει και τα φυσικά σάκχαρα, γι’ αυτό δεν εμφανίζεται ημερήσιο ποσοστό.',
    whoSalt: 'ΠΟΥ: κάτω από 5 g αλάτι την ημέρα.', refKcal: 'Η τιμή αναφοράς των ετικετών της ΕΕ είναι 2.000 kcal την ημέρα. Οι δικές σου ανάγκες διαφέρουν.', whoSat: 'ΠΟΥ: κορεσμένα λιπαρά κάτω από 10 % της ενέργειας (περίπου 22 g στις 2.000 kcal).',
    state: { ok: 'μέσα στο όριο', near: 'κοντά στο όριο', over: 'πάνω από το όριο' }, nut: { sugars: 'σάκχαρα', salt: 'αλάτι', kcal: 'ενέργεια', sat: 'κορεσμένα λιπαρά' },
    lowerBound: (k, n) => `Τουλάχιστον τόσο: ${n} ${n === 1 ? 'τρόφιμο που κατέγραψες δεν δηλώνει' : 'τρόφιμα που κατέγραψες δεν δηλώνουν'} ${k}.`,
    uncounted: n => `${n} ${n === 1 ? 'παλαιότερη καταγραφή δεν έχει' : 'παλαιότερες καταγραφές δεν έχουν'} ποσότητα και δεν ${n === 1 ? 'υπολογίζεται' : 'υπολογίζονται'}.`,
    todayList: 'Καταγράφηκαν σήμερα', removeItem: name => `Αφαίρεση «${name}»`, removedMsg: name => `Αφαιρέθηκε το «${name}».`, noAmount: 'χωρίς ποσότητα',
    pickTitle: name => `Πόσο από «${name}»;`, sameAsLast: label => `Όπως την τελευταία φορά · ${label}`,
    customLabel: u => `Άλλη ποσότητα (${u})`, customHint: `από ${AMOUNT_MIN} έως ${AMOUNT_MAX.toLocaleString('el')}`, logIt: 'Καταγραφή', cancel: 'Άκυρο',
    badAmount: `Γράψε μια ποσότητα από ${AMOUNT_MIN} έως ${AMOUNT_MAX.toLocaleString('el')}.`,
    loggedAmount: (name, label) => `Καταγράφηκε ${label} από «${name}» για σήμερα.`,
    portion: { serving: (a, u) => `1 μερίδα (${a} ${u})`, pack: (a, u) => `Όλη η συσκευασία (${a} ${u})`, unit: (a, u) => `1 τεμάχιο (${a} ${u})`, g: (a, u) => `${a} ${u}`, glass: a => `1 ποτήρι (${a} ml)`, cup: a => `1 φλιτζάνι (${a} ml)`, can: a => `1 κουτάκι (${a} ml)`, bottle: a => `1 μπουκάλι (${a} ml)`, custom: (a, u) => `${a} ${u}` },
    quickLogEmpty: 'Άνοιξε ή αποθήκευσε ένα τρόφιμο για να ξεκλειδώσεις την καταγραφή με ένα πάτημα.',
    loggedMsg: name => `Καταγράφηκε το «${name}» για σήμερα.`,
    more: 'Ο Φακός μου και αντίγραφο',
    lensLabel: 'Ο Φακός μου: δες ό,τι σε νοιάζει σε κάθε προϊόν (όρια της ΕΕ για τους ισχυρισμούς διατροφής):',
    backupExport: 'Εξαγωγή αντιγράφου', backupImport: 'Επαναφορά αντιγράφου',
    backupDone: 'Το αντίγραφο κατέβηκε. Περιέχει μόνο τα δεδομένα αυτής της συσκευής.',
    restoreDone: n => `Επαναφέρθηκαν ${n} στοιχεία. Επαναφόρτωση…`,
    restoreBad: 'Το αρχείο δεν είναι έγκυρο αντίγραφο FoodScan.',
    trustEye: 'Έλεγχος δεδομένων',
    confHigh: 'Τα νούμερα βγαίνουν', confMed: 'Δες τις λεπτομέρειες', confLow: 'Χρειάζεται έλεγχο',
    confHighDesc: 'Τα νούμερα της ετικέτας δεν αντιφάσκουν μεταξύ τους. Προέρχονται από κοινοτική βάση δεδομένων και δεν έχουν επαληθευτεί σε εργαστήριο.',
    confMedDesc: 'Δεν αποδεικνύεται κάτι λάθος, αλλά κάτι περιορίζει την αξιοπιστία της εγγραφής. Έλεγξε τη συσκευασία.',
    confLowDesc: 'Η εγγραφή αντιφάσκει με τον εαυτό της. Εμπιστεύσου τη συσκευασία.',
    energyOk: (r, e) => `Η ενέργεια ταιριάζει με τα μακροθρεπτικά (${r} kcal στην πηγή, περίπου ${e} kcal από υδατάνθρακες, πρωτεΐνη, λιπαρά και ίνες).`,
    energyHigh: (r, e) => `Η αναφερόμενη ενέργεια (${r} kcal) είναι υψηλότερη από όσο εξηγούν οι υδατάνθρακες, η πρωτεΐνη και τα λιπαρά (περίπου ${e} kcal). Μπορεί να λείπει ή να είναι λάθος κάποια τιμή. Έλεγξε τη συσκευασία.`,
    energyLow: (r, e) => `Η αναφερόμενη ενέργεια (${r} kcal) είναι χαμηλότερη από ό,τι δείχνουν τα μακροθρεπτικά (περίπου ${e} kcal). Η στρογγυλοποίηση ή μια λάθος τιμή μπορεί να το εξηγεί. Έλεγξε τη συσκευασία.`,
    skipAlcohol: 'Η ενέργεια δεν ελέγχεται στα αλκοολούχα ποτά: το αλκοόλ προσθέτει ενέργεια που δεν φαίνεται στα μακροθρεπτικά.',
    skipPolyols: 'Η ενέργεια δεν ελέγχεται επειδή αναφέρονται πολυόλες (αλκοόλες ζάχαρης).',
    compLabel: (h, t) => `Πληρότητα ετικέτας: ${h} από ${t} βασικά πεδία`,
    fields: { kcal: 'ενέργεια', sugars: 'σάκχαρα', 'sat. fat': 'κορεσμένα λιπαρά', salt: 'αλάτι', protein: 'πρωτεΐνη', fibre: 'φυτικές ίνες', ingredients: 'συστατικά', NOVA: 'ομάδα NOVA' },
    missingList: list => `Λείπουν: ${list.join(', ')}.`,
    ctxSugar: (g, tsp, u) => `${String(g).replace('.', ',')} g σάκχαρα στα 100 ${u}, περίπου ${String(tsp).replace('.', ',')} κ.γ.`,
    ctxSalt: (g, pct, u) => `${String(g).replace('.', ',')} g αλάτι στα 100 ${u}: ${pct}% του ορίου του ΠΟΥ των 5 g ημερησίως`,
    ctxNova: n => `Επεξεργασία: NOVA ${n} (${['', 'ανεπεξέργαστο ή ελάχιστα επεξεργασμένο', 'μαγειρικό συστατικό', 'επεξεργασμένο', 'υπερεπεξεργασμένο'][n] || ''})`,
    hadToday: '+ Έφαγα σήμερα', hadTodayDone: 'Καταγράφηκε σήμερα ✓ · πρόσθεσε κι άλλο',
    pinCompare: 'Καρφίτσωμα για σύγκριση', pinnedCompare: 'Στη σύγκριση ✓',
    trayCount: n => `Σύγκριση (${n}/${MAX_COMPARE})`, trayOpen: 'Σύγκρινε τώρα', trayClear: 'Καθαρισμός',
    cmpTitle: 'Σύγκριση δίπλα-δίπλα',
    cmpSub: 'Τιμές ανά 100 g ή 100 ml από τις εγγραφές σου· ένα ρόφημα και ένα στερεό δεν έχουν την ίδια βάση. Έλεγχε πάντα τα αλλεργιογόνα στη συσκευασία.',
    cmpClose: 'Κλείσιμο', cmpRemove: 'Αφαίρεση', colMetric: 'Κριτήριο',
    mGrade: 'Βαθμός', mNova: 'NOVA', mKcal: 'Ενέργεια (kcal)', mSugar: 'Σάκχαρα g (κ.γ.)', mProt: 'Πρωτεΐνη (g)', mFiber: 'Φυτικές ίνες (g)', mSalt: 'Αλάτι (g)', mLens: 'Ο Φακός μου',
    allergyNote: 'Ο έλεγχος συστατικών δεν αποτελεί ιατρική βεβαίωση για αλλεργίες: διάβαζε πάντα τη συσκευασία.',
    welcomeSub: 'Σκάναρε ή άνοιξε ένα τρόφιμο για να ξεκινήσεις. Νέο κινητό; Επανάφερε το αντίγραφό σου και ρύθμισε τον Φακό σου παρακάτω.',
    perBasis: { g: 'ανά 100 g', ml: 'ανά 100 ml' },
    mixedBasis: 'Αυτά τα προϊόντα δεν έχουν την ίδια βάση (ανά 100 g και ανά 100 ml), οπότε καμία στήλη δεν σημειώνεται ως καλύτερη.',
    priorityTitle: 'Μια επιλογή για τις προτεραιότητές σου', priorityFrom: 'Από τις πρόσφατες σαρώσεις και τα αποθηκευμένα τρόφιμα. Δεν ελέγχεται η διαθεσιμότητα· επιβεβαίωσε τη συσκευασία, ειδικά τα αλλεργιογόνα.', priorityCompare: 'Σύγκρινε τα δύο προϊόντα',
    srcLabel: 'Πηγή βαθμού', sourceUpdated: 'Ενημέρωση εγγραφής στη βάση', unknownDate: 'Χωρίς ημερομηνία', compareUncertain: 'Ορισμένες εγγραφές έχουν αβέβαιη βάση ή ελλιπή στοιχεία. Δεν επισημαίνεται καλύτερη διατροφική τιμή.', equalSwap: (value, unit) => `Για ίση ποσότητα 100 ${unit}: ${value} g λιγότερα σάκχαρα στο προϊόν με τη χαμηλότερη τιμή. Δεν είναι εκτίμηση πρόσληψης.`,
    src: { published: 'Δημοσιευμένο Nutri-Score', calculated: 'Υπολογισμός από την εγγραφή', similar: 'Εκτίμηση από παρόμοια προϊόντα', label: 'Η φωτογραφία της ετικέτας σου', none: 'Χωρίς βαθμό στην εγγραφή' },
    srcTip: {
      published: 'Ο βαθμός που δημοσιεύεται με την εγγραφή (Open Food Facts). Το FoodScan τον ελέγχει με τους αριθμούς.',
      calculated: 'Η εγγραφή δεν έχει χρησιμοποιήσιμο δημοσιευμένο βαθμό, οπότε το FoodScan τον υπολόγισε με τους κανόνες Nutri-Score 2023 από τους δικούς της αριθμούς.',
      similar: 'Η εγγραφή δεν έχει δικούς της αριθμούς: αυτό είναι το εύρος παρόμοιων προϊόντων, όχι υπολογισμός για αυτό το προϊόν.',
      label: 'Υπολογισμένος από τους αριθμούς της ετικέτας που έγραψες ή επιβεβαίωσες σε αυτή τη συσκευή.',
      none: 'Ούτε δημοσιευμένος βαθμός ούτε αρκετοί αριθμοί για υπολογισμό.'
    },
    labelNote: 'Οι αριθμοί που έγραψες από την ετικέτα αντικαθιστούν εδώ τις τιμές της βάσης, στο καθημερινό τσεκάρισμα και στη σύγκριση.',
    confHighLabel: 'Τα νούμερα της ετικέτας δεν αντιφάσκουν μεταξύ τους. Όπου έδωσες αριθμό από τη δική σου ετικέτα, αντικαθιστά την τιμή της βάσης· τα υπόλοιπα προέρχονται από κοινοτική βάση δεδομένων.',
    weekTitle: 'Τελευταίες 7 ημέρες', weekLogged: n => `${n} από 7 ημέρες με καταγραφή`, weekAvgSugar: v => `μέσος όρος σακχάρων ${String(v).replace('.', ',')} g την ημέρα`, weekAvgSalt: v => `μέσος όρος αλατιού ${String(v).replace('.', ',')} g την ημέρα`,
    weekOver: n => `${n} ${n === 1 ? 'ημέρα' : 'ημέρες'} πάνω από την αναφορά αλατιού`,
    weekOnly: 'Οι μέσοι όροι χρησιμοποιούν μόνο ημέρες με ποσότητες, και ένα τρόφιμο που δεν δηλώνει ένα θρεπτικό συστατικό δεν προσθέτει τίποτα σε αυτό, οπότε μπορεί να βγαίνουν χαμηλοί. Μία βαριά ημέρα είναι μια μπάρα, όχι αποτυχία.',
    weekBars: 'συνολικά σάκχαρα σε σχέση με τη μέγιστη καταγραφή', weekAbout: 'Για αυτούς τους μέσους όρους',
    listBest: (name, a, b) => `Μεγαλύτερη βελτίωση: ${name} (${a} → ${b})`,
    listTitle: 'Λίστα αλλαγών', listSub: 'Πιο υγιεινά προϊόντα για την επόμενη φορά, με τη χαμηλότερη τρέχουσα καταγεγραμμένη τιμή (ημερήσια δεδομένα). Τίποτα δεν εκτιμάται.',
    listAdd: '+ Λίστα αλλαγών', listOn: 'Στη λίστα ✓', listAddedMsg: n => `Προστέθηκε το «${n}» στη λίστα αλλαγών.`, listRemovedMsg: n => `Αφαιρέθηκε το «${n}» από τη λίστα αλλαγών.`, listRemove: n => `Αφαίρεση «${n}» από τη λίστα αλλαγών`,
    listInstead: (n, g) => `αντί για ${n}${g ? ` (${g})` : ''}`, listMore: n => `και ${n} ακόμη`,
    listCount: n => `${n} ${n === 1 ? 'αλλαγή' : 'αλλαγές'}`, listGain: (i, n, g) => `${i} από ${n} αλλαγές με βαθμό βελτιώνουν τον βαθμό (+${g} βαθμίδες συνολικά)`,
    listTotal: (v, k, n) => `${v} με τρέχουσες καταγεγραμμένες τιμές για ${k} από ${n}`, listCheaper: n => `φθηνότερες ανά kg ή λίτρο από όσα σκάναρες: ${n}`, listDearer: n => `ακριβότερες ανά kg ή λίτρο: ${n}`,
    listNoPrice: 'χωρίς καταγεγραμμένη τιμή', listOlder: 'παλαιότερη τιμή',
    locLabel: 'Τιμές και μερίδες για', locChange: 'Αλλαγή χώρας', locAuto: 'Αυτόματα (ακολούθησε την τοποθεσία μου)', locPick: 'Διάλεξε χώρα…',
    locSrc: { choice: 'δική σου επιλογή', profile: 'δική σου επιλογή', network: 'από τη σύνδεσή σου', device: 'από το ρολόι του κινητού σου', language: 'εκτίμηση από τη γλώσσα σου' },
    locUnknownTitle: 'Πού ψωνίζεις;',
    locUnknownSub: 'Το FoodScan δεν μπόρεσε να καταλάβει σε ποια χώρα βρίσκεσαι και γι’ αυτό δεν δείχνει τιμές. Διάλεξε τη χώρα σου για τοπικές, χρονολογημένες τιμές και για τα μεγέθη ποτών που χρησιμοποιούνται εκεί.',
    locSuggest: (to, from) => `Το ρολόι του κινητού σου δείχνει ότι βρίσκεσαι σε: ${to}, ενώ η σύνδεσή σου δείχνει: ${from}. Ποια να χρησιμοποιήσει το FoodScan;`,
    locUse: n => `Χρήση: ${n}`, locKeep: n => `Να μείνει: ${n}`, locSaved: n => `Εμφανίζονται τώρα τιμές και μερίδες για: ${n}.`
  }
};

/* The app keeps the language in the profile and mirrors it on <html lang>. */
function lang() {
  try { const p = JSON.parse(localStorage.getItem('fs13:profile') || 'null'); if (p?.language === 'el' || p?.language === 'en') return p.language; } catch {}
  return String(document.documentElement.lang || navigator.language || 'en').toLowerCase().startsWith('el') ? 'el' : 'en';
}
const isEl = () => lang() === 'el';
const dec = v => (isEl() ? String(v).replace('.', ',') : String(v));   // Greek decimal comma
const tr = () => TX[lang()];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const readRaw = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
/* Exact revisions avoid stale results after a same-length edit, without building large render keys. */
const revisionFor = createRevisionTracker();
const readSig = key => revisionFor(key, readRaw(key));
const readJSON = (key, fallback) => { try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; } };
const writeJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

const getLenses = () => { const a = readJSON(LENS_KEY, []); return Array.isArray(a) ? a.filter(id => LENSES.some(l => l.id === id)) : []; };
const toggleLens = id => { const s = new Set(getLenses()); s.has(id) ? s.delete(id) : s.add(id); writeJSON(LENS_KEY, [...s]); };

const getDailyLog = () => { const a = readJSON(DAILY_KEY, []); return Array.isArray(a) ? a : []; };
function safeGrade(p) {
  if (!p) return null;
  try { const v = assessGrade(p); if (v?.status === 'withheld') return null; if (v && ['reported', 'estimated'].includes(v.status) && /^[A-E]$/.test(String(v.grade || ''))) return v.grade; } catch { return null; }
  return /^[A-E]$/.test(String(p.labelGrade || '')) ? p.labelGrade : null;   // the shopper's own label calculation, when the database has no grade
}
const getList = () => { const a = readJSON(LIST_KEY, []); return Array.isArray(a) ? a.filter(x => x && /^\d{14}$/.test(x.gtin)) : []; };

/* ---- 100: prices for the swap list: the same line the swap rows show (lowest current recorded price, else the last recorded one, marked older), from
 * GET /api/prices/peek (the daily data), five barcodes a request, two requests at a time. A product with no recorded price simply has none: nothing is estimated. */
const lineOf = v => { if (!v) return null; const o = v.best || v.latest; return o && o.price > 0 ? { price: o.price, currency: o.currency || v.currency || 'EUR', retailer: o.retailer || '', older: !v.best, date: o.date, unitPrice: o.unitPrice, unitBasis: o.unitBasis } : null; };
const PRICE_TTL = 10 * 60 * 1000;
const priceBook = new Map();   // GTIN-14 -> { at, line }
let priceBusy = false, priceVersion = 0;
function wantPrices(list) {
  if (priceBusy) return;
  const codes = [], seen = new Set();
  for (const it of list) for (const c of [it.code, it.forCode]) {
    const k = gtin14(c), e = k && priceBook.get(k);
    if (k && gtinCheckOk(c) && !seen.has(k) && !(e && Date.now() - e.at < PRICE_TTL)) { seen.add(k); codes.push(String(c)); }   // a code with a bad check digit has no price and would fail the whole batch
  }
  if (!codes.length) return;
  priceBusy = true;
  let m = ''; try { m = detectMarket().code || ''; } catch {}
  const batches = []; for (let i = 0; i < codes.length; i += 5) batches.push(codes.slice(i, i + 5));
  const retrySoon = Date.now() - PRICE_TTL + 60000;   // a failed batch is asked again in a minute
  const worker = async () => {
    while (batches.length) {
      const b = batches.shift();
      try {
        const r = await fetch(`/api/prices/peek?codes=${b.join(',')}${m ? `&market=${m}` : ''}`, { headers: { accept: 'application/json' } }), j = r.ok ? await r.json() : null;
        const by = new Map((j?.items || []).map(i => [gtin14(i.code), i]));
        for (const c of b) priceBook.set(gtin14(c), { at: j ? Date.now() : retrySoon, line: lineOf(by.get(gtin14(c))), failed: !j });
      } catch { for (const c of b) priceBook.set(gtin14(c), { at: retrySoon, line: null, failed: true }); }
    }
  };
  Promise.all([worker(), worker()]).finally(() => { priceBusy = false; priceVersion++; schedule(); });
}
/* 99: a check-in is a food AND an amount. The amount is remembered per food, so the next time is one tap. */
const getPortions = () => { const m = readJSON(PORTION_KEY, {}); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; };
function addDailyLog(prod, amount, kind) {
  const entry = logEntry(prod, amount, kind, { day: todayKey(), at: Date.now(), grade: safeGrade(prod) });
  if (!entry) return null;
  const ok = writeJSON(DAILY_KEY, [...getDailyLog(), entry].slice(-240));
  if (ok) writeJSON(PORTION_KEY, rememberPortion(getPortions(), entry.gtin, entry.grams, entry.portion, entry.at));
  return ok ? entry : null;
}
const entryKey = x => x.gtin || gtin14(x.barcode) || String(x.barcode);
function removeDailyLog(at, key) {
  const log = getDailyLog(), next = log.filter(x => !(x.at === at && entryKey(x) === key));
  return next.length !== log.length && writeJSON(DAILY_KEY, next);
}
const sameFood = (a, b) => { const x = gtin14(a), y = gtin14(b); return x && y ? x === y : String(a) === String(b); };

const getCompareList = () => { const a = readJSON(COMPARE_KEY, []); return Array.isArray(a) ? a.filter(x => x && /^\d{8,14}$/.test(String(x.barcode))).slice(0, MAX_COMPARE) : []; };
function hasRestrictions() {
  const profile = readJSON('fs13:profile', null);
  return !!(profile?.avoids?.length || profile?.diet && profile.diet !== 'none' || (!profile && readRaw('fs13:profile')));
}
function compareSnapshot(prod) {
  const n = prod.nutrition || {}, dq = dataQuality(prod);
  const basis = ['g', 'ml'].includes(prod.basis) ? prod.basis : null;
  const comparable = dq.state === 'usable' && confirmedBasis(prod) && !prod.nutritionEstimated && !prod.labelPhoto && !hasRestrictions();
  return { barcode: String(prod.barcode), name: String(prod.name || prod.barcode).slice(0, 72), brand: String(prod.brand || '').slice(0, 48), basis, comparable, grade: safeGrade(prod), nova: prod.nova ?? null, kcal: num(n.kcal), sugars: num(n.sugars), protein: num(n.protein), fiber: num(n.fiber), salt: num(n.salt) };
}
function toggleCompare(prod) {
  if (!prod?.barcode) return false;
  const list = getCompareList(), idx = list.findIndex(x => sameFood(x.barcode, prod.barcode)), n = prod.nutrition || {};
  if (idx >= 0) { list.splice(idx, 1); writeJSON(COMPARE_KEY, list); return false; }
  if (list.length >= MAX_COMPARE) list.shift();
  list.push(compareSnapshot(prod));
  writeJSON(COMPARE_KEY, list);
  return true;
}

/* The app keeps opened and saved products as { product, at } rows. 99: keyed by GTIN-14, so a UPC-A, an EAN-13 and a GTIN-14 of one product are one chip
 * (the first row found wins; the app lists saved foods first, then history, newest first). */
const recordKey = code => gtin14(code) || (/^\d{8,14}$/.test(code) ? code : null);
/* 100: the label numbers a shopper typed or confirmed (prices/reader-v85.js keeps them under fs85:label:<code>) are laid over the database record, and the whole map is
 * rebuilt only when the saved list, the history or a label changed (before, every call parsed up to a megabyte of JSON). */
function labelKeys() {
  const idx = new Map();
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), g = k && labelCode(k); if (g) idx.set(g, k); } } catch {}
  return idx;
}
let recCache = { key: null, map: null };
const recordsKey = labels => [readSig('fs13:saved'), readSig('fs13:history'), ...[...labels].map(([g, k]) => g + readSig(k))].join('|');
function readAllRecords() {
  const labels = labelKeys(), key = recordsKey(labels);
  if (recCache.key === key) return recCache.map;
  const map = new Map();
  for (const store of ['fs13:saved', 'fs13:history']) {
    const rows = readJSON(store, []);
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const p = row?.product || row, code = String(p?.barcode || row?.barcode || '').trim(), k = recordKey(code);
      if (!k) continue;
      const prev = map.get(k), at = row?.at || 0;
      map.set(k, newestDailyRecord(prev, { key: k, product: p, saved: store === 'fs13:saved', at }));
    }
  }
  for (const [k, rec] of map) {
    const lk = labels.get(k);
    if (lk) rec.product = mergeLabel(rec.product, readJSON(lk, null));
  }
  recCache = { key, map };
  return map;
}
/* A product page opened from a shared link has no history row until the app has written one; the app's own snapshot list (fs591:source-snapshots) can already hold it. */
const snapshotIndex = createSnapshotIndex(recordKey);
function snapshotRecord(code) {
  const k = recordKey(code), rec = snapshotIndex(readRaw('fs591:source-snapshots')).get(k);
  if (!rec) return null;
  const lk = labelKeys().get(k);
  return lk ? { ...rec, product: mergeLabel(rec.product, readJSON(lk, null)) } : rec;
}

/* Optional priority suggestions use the existing same-food and restriction engines.
 * Lazy-load after the product result; never call a data API or delay the grade. */
let priorityDeps = null, priorityDepsPending = false, priorityDepsVersion = 0;
function loadPriorityDeps() {
  if (priorityDeps || priorityDepsPending) return;
  priorityDepsPending = true;
  Promise.all([
    import('./assets/comparison-guards-v111.mjs'),
    import('./assets/chunk-AHTU2MHF-v111.js'),
    import('./assets/chunk-TTXUOT36-v111.js')
  ]).then(([guards,food,profile]) => {
    priorityDeps = { ...guards, family: food.d, check: profile.o, normalize: profile.h };
    priorityDepsVersion++; schedule();
  }).catch(() => {}).finally(() => { priorityDepsPending = false; });
}
function priorityRecord(p, now) {
  return !!p && p.provenance === 'off' && !p.partial && !p.catalogueSnapshot && !p.labelPhoto && !p.nameMissing &&
    validBarcode(String(p.barcode || '')) && confirmedBasis(p) && !p.nutritionEstimated &&
    Number.isFinite(p.fetchedAt) && p.fetchedAt > 0 && p.fetchedAt <= now + 300000 && now - p.fetchedAt <= 86400000 &&
    (p.schemaVersion || 0) >= 10 && dataQuality(p).state === 'usable' && assessGrade(p).status !== 'withheld';
}
function localPriorityChoice(base, ids) {
  if (!ids.length) return null;
  if (!priorityDeps) { loadPriorityDeps(); return null; }
  const now = Date.now(), d = priorityDeps;
  if (!priorityRecord(base,now) || d.sourceEvidenceIssues(base).length) return null;
  const profile = d.normalize(readJSON('fs13:profile', {}));
  const restricted = !!(profile.avoids.length || profile.diet !== 'none');
  if (restricted && (!base.ingredients?.trim() || d.check(base,profile).status !== 'clear')) return null;
  const records = [...readAllRecords().values()].sort((a,b)=>b.at-a.at).slice(0,80);
  const byCode = new Map(records.map(r=>[r.key,r]));
  for (const [key,rec] of snapshotIndex(readRaw('fs591:source-snapshots'))) {
    byCode.set(key,newestDailyRecord(byCode.get(key),rec));
  }
  const rootGrade = assessGrade(base);
  return priorityUpgrade(base,[...byCode.values()].map(r=>r.product),ids,(a,p)=>{
    if (!priorityRecord(p,now) || d.sourceEvidenceIssues(p).length || !d.compatibleFoods(a,p,d.family)) return false;
    if (restricted && (!p.ingredients?.trim() || d.check(p,profile).status !== 'clear')) return false;
    const g = assessGrade(p), method = x => (x.method || '').replace(/-calculated$/,'');
    if (rootGrade.grade && g.grade && method(rootGrade) && method(rootGrade) === method(g) && 'ABCDE'.indexOf(g.grade) > 'ABCDE'.indexOf(rootGrade.grade)) return false;
    return true;
  });
}

function routeInfo() {
  const h = location.hash.startsWith('#/') ? location.hash.slice(1).split('?')[0] : location.pathname;
  const m = h.match(/^\/p\/(\d{8,14})\/?$/);
  if (m) return { page: 'product', code: m[1] };
  const pair = h.match(/^\/compare\/(\d{8,14})\/(\d{8,14})\/?$/);
  if (pair) return { page: 'compare', code: pair[1], to: pair[2] };
  if (/^\/scan\/?$/.test(h)) return { page: 'scan', code: '' };
  if (h === '/' || h === '' || h === '/index.html') return { page: 'home', code: '' };
  return { page: 'other', code: '' };
}

/* Re-drawing is skipped when nothing the card shows has changed: the app mutates the page often, and a card that rebuilds itself on every mutation
 * flickers and replaces the button under the finger (the 98.0.0 draft rebuilt the hub 11 times a second while idle). */
const lastHtml = new WeakMap();
/* 108.7: the site's CSP (style-src 'self') blocks style attributes in HTML, so the dials, week bars and meters never filled. Sizes are written as
 * data-fs-style and applied through the CSSOM, which the CSP allows (the same convention as prices/reader-v85.js). */
function applyStyles(root) { root?.querySelectorAll?.('[data-fs-style]').forEach(n => { n.style.cssText = n.dataset.fsStyle; n.removeAttribute('data-fs-style'); }); }
function paint(el, html, after) {
  if (lastHtml.get(el) === html) return false;
  lastHtml.set(el, html); el.innerHTML = html; applyStyles(el); after?.(el);
  return true;
}

/* ---- 99: "how much?" -----------------------------------------------------------------------------------------
 * A tap on a food opens one row of amounts: the product's own serving, its pack or one unit, a glass/cup/can/bottle or 30/50/100/150 g, the amount
 * of last time (one tap), or a typed number. Nothing is logged without an amount, and no amount is ever guessed. */
let picker = null;   // { gtin, where: 'hub' | 'product', focus }: the food whose amounts are open
const unitOf = p => (p?.basis === 'ml' ? 'ml' : 'g');
const portionLabel = (t, kind, amount, unit) => (t.portion[kind] || t.portion.custom)(dec(amount), unit);
function pickerHtml(p) {
  const t = tr(), unit = unitOf(p), key = gtin14(p.barcode) || String(p.barcode), last = getPortions()[key], name = p.name || p.barcode;
  const lastOk = last && num(last.amount) != null && last.amount >= AMOUNT_MIN && last.amount <= AMOUNT_MAX;
  const presets = presetsFor(p, marketNow().code).filter(x => !(lastOk && x.amount === last.amount));
  return `<div class="fs99-pick" role="group" aria-label="${esc(t.pickTitle(name))}">
    <p class="fs98-sec__label">${esc(t.pickTitle(name))}</p>
    <div class="fs98-chips">${lastOk ? `<button type="button" class="fs98-btn fs98-btn--sm fs98-btn--primary" data-fs99-amt="${last.amount}" data-fs99-kind="${esc(last.kind)}">${esc(t.sameAsLast(portionLabel(t, last.kind, last.amount, unit)))}</button>` : ''}${presets.map(x => `<button type="button" class="fs98-chip" data-fs99-amt="${x.amount}" data-fs99-kind="${esc(x.kind)}">${esc(portionLabel(t, x.kind, x.amount, unit))}</button>`).join('')}</div>
    <form class="fs99-custom" data-fs99-custom novalidate>
      <label class="fs99-custom__l"><span>${esc(t.customLabel(unit))}</span><input type="text" inputmode="decimal" autocomplete="off" maxlength="7" placeholder="${esc(t.customHint)}" data-fs99-input></label>
      <button type="submit" class="fs98-btn fs98-btn--sm fs98-btn--primary">${esc(t.logIt)}</button>
      <button type="button" class="fs98-btn fs98-btn--sm" data-fs99-cancel>${esc(t.cancel)}</button>
    </form>
    <p class="fs98-status fs99-err" role="alert" data-fs99-err></p></div>`;
}
/** Hooks up the amounts row inside `root`. `done(message)` redraws the card and says what happened. */
function wirePicker(root, p, done) {
  if (!root) return;
  const t = tr(), unit = unitOf(p), name = p.name || p.barcode;
  const fail = () => { const e = root.querySelector('[data-fs99-err]'); if (e) e.textContent = t.badAmount; };
  const commit = (amount, kind) => {
    const entry = addDailyLog(p, amount, kind);
    if (!entry) return fail();
    picker = null; done(t.loggedAmount(name, portionLabel(t, kind, entry.grams, unit)));
  };
  root.querySelectorAll('[data-fs99-amt]').forEach(b => b.addEventListener('click', () => commit(Number(b.dataset.fs99Amt), b.dataset.fs99Kind)));
  const form = root.querySelector('[data-fs99-custom]');
  form?.addEventListener('submit', ev => { ev.preventDefault(); const a = parseAmount(form.querySelector('[data-fs99-input]')?.value); if (a == null) return fail(); commit(a, 'custom'); });
  root.querySelector('[data-fs99-cancel]')?.addEventListener('click', () => { picker = null; done(''); });
  root.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); picker = null; done(''); } });
  if (picker?.focus) { picker.focus = false; root.querySelector('[data-fs99-amt], [data-fs99-input]')?.focus(); }
}

/** Today’s totals: what was actually eaten (amount x the food's numbers), never an average per 100 g. */
function intakeHtml(t, di, aboutOpen) {
  const el = isEl(), cells = [
    ['sugars', t.sugarsToday, null, 'g'],
    ['salt', t.saltToday, LIMITS.salt, 'g', v => t.ofLimit(dec(v), LIMITS.salt, 'g')],
    ['kcal', t.kcalToday, LIMITS.kcal, 'kcal', v => t.ofKcal(v, LIMITS.kcal)],
    ['sat', t.satToday, LIMITS.sat, 'g', v => t.ofLimit(dec(v), LIMITS.sat, 'g')]
  ];
  /* 104: one dial per limit, always on screen (empty until an amount is logged) so Home opens on the day at a glance. The ring is the progress bar; "≥" marks a
   * total that is a lower bound because a logged food does not report that nutrient, and the sentence under the dials says which. */
  const lows = [];
  const rows = cells.map(([k, label, lim, unit, text]) => {
    const v = di.counted ? di.totals[k] : null, pr = progress(v, lim), name = t.ring[k], max = t.ofMax(k === 'kcal' ? lim.toLocaleString(el ? 'el' : 'en') : lim, unit);
    if (k === 'sugars') {
      const low = di.missing[k] > 0;
      if (low) lows.push(t.lowerBound(t.nut[k], di.missing[k]));
      const grams = v == null ? '—' : (low ? '≥ ' : '') + dec(v) + ' g';
      return `<div class="fs99-row fs104-tile fs104-tile--none"><span class="fs104-ring" aria-hidden="true"><b>g</b></span><span class="fs98-stat__k">${esc(name)}</span><span class="fs99-val">${esc(grams)}</span></div>`;
    }
    if (!pr) return `<div class="fs99-row fs104-tile fs104-tile--none"><span class="fs104-ring" aria-hidden="true"><b>—</b></span><span class="fs98-stat__k">${esc(name)}</span><span class="fs99-val">${esc(max)}</span></div>`;
    const low = di.missing[k] > 0; if (low) lows.push(t.lowerBound(t.nut[k], di.missing[k]));
    return `<div class="fs99-row fs104-tile fs99-row--${pr.state}" data-fs-style="--p:${pr.bar}"><span class="fs104-ring fs99-meter" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(pr.pct, 100)}" aria-valuetext="${esc(`${text(v)} · ${pr.pct} % · ${t.state[pr.state]}`)}"><b>${pr.pct}<small>%</small></b></span><span class="fs98-stat__k">${esc(name)}</span><span class="fs99-val">${low ? '≥ ' : ''}${esc(`${k === 'kcal' ? Math.round(v).toLocaleString(el ? 'el' : 'en') : dec(v)} / ${k === 'kcal' ? lim.toLocaleString(el ? 'el' : 'en') : lim} ${unit}`)}</span></div>`;
  }).join('');
  return `<div class="fs98-sec fs99-intake fs100-wide"><p class="fs98-sec__label">${esc(t.intakeTitle)}</p>
    <div class="fs99-rows fs104-dials">${rows}</div>
    ${di.counted ? lows.map(x => `<p class="fs99-low fs104-lowline">${esc(x)}</p>`).join('') : `<p class="fs98-sub">${esc(t.intakeNone)}</p>`}
    ${di.uncounted ? `<p class="fs98-sub fs99-low">${esc(t.uncounted(di.uncounted))}</p>` : ''}
    <details class="fs99-about"${aboutOpen ? ' open' : ''}><summary>${esc(t.aboutLimits)}</summary><ul class="fs99-notes"><li>${esc(t.whoSugars)}</li><li>${esc(t.whoSalt)}</li><li>${esc(t.whoSat)}</li><li>${esc(t.refKcal)}</li></ul></details></div>`;
}
function todayListHtml(t, rows) {
  if (!rows.length) return '';
  const items = rows.slice().reverse().slice(0, 8).map(x => {
    const amt = num(x.grams) ? `${dec(x.grams)} ${x.basis === 'ml' ? 'ml' : 'g'}` : t.noAmount;
    return `<li><span class="fs99-li__n">${esc(x.name)}</span><span class="fs99-li__a">${esc(amt)}</span><button type="button" class="fs99-x" data-fs99-rm="${esc(x.at)}" data-fs99-key="${esc(entryKey(x))}" data-fs99-name="${esc(x.name)}" aria-label="${esc(t.removeItem(x.name))}">✕</button></li>`;
  }).join('');
  return `<div class="fs98-sec"><p class="fs98-sec__label">${esc(t.todayList)}</p><ul class="fs99-list">${items}</ul></div>`;
}

const money = (v, cur = 'EUR') => { try { return new Intl.NumberFormat(isEl() ? 'el-GR' : 'en-GB', { style: 'currency', currency: cur }).format(v); } catch { return `${v.toFixed(2)} ${cur}`; } };

/* My Lens and the backup live in one folded block. 100: it is also what a first-time visitor on a new phone sees, so "Restore backup" is never hidden. */
function moreHtml(t, el, open) {
  const active = new Set(getLenses());
  const lensChips = LENSES.map(l => `<button type="button" class="fs98-chip" data-fs98-lens="${esc(l.id)}" aria-pressed="${active.has(l.id)}" title="${esc(el ? l.ruleEl : l.ruleEn)}">${esc(el ? l.el : l.en)}</button>`).join('');
  return `<details class="fs98-more"${open}><summary>${esc(t.more)}</summary>
      <div class="fs98-sec"><p class="fs98-sec__label">${esc(t.lensLabel)}</p><div class="fs98-chips">${lensChips}</div></div>
      <div class="fs98-foot"><span>${esc(t.allergyNote)}</span>
        <div class="fs98-chips">
          <button type="button" class="fs98-btn fs98-btn--sm" data-fs98-export>${esc(t.backupExport)}</button>
          <button type="button" class="fs98-btn fs98-btn--sm" data-fs98-import>${esc(t.backupImport)}</button>
          <input type="file" accept="application/json,.json" hidden id="fs98-import-input">
        </div>
      </div>
    </details>`;
}
/* 102: where is this shopper? One answer, shared with the price card, the Prices page and the swaps (prices/market-v83.mjs): the shopper's choice, else the network's
 * country, else the phone's clock, else the browser language (a guess), else nothing (the app asks, and shows no prices). It is on Home because the country decides
 * which shops' prices appear and which drink sizes the one-tap amounts offer; a new phone sees it first. */
const marketNow = () => { try { return detectMarket(); } catch { return { code: '', source: 'unknown' }; } };
let countryOpts = { lang: '', html: '' };
function countryOptionsHtml(language) {
  if (countryOpts.lang !== language) countryOpts = { lang: language, html: marketsSorted(language).map(c => `<option value="${esc(c.code)}">${marketFlag(c.code) ? `${marketFlag(c.code)} ` : ''}${esc(c.name)}</option>`).join('') };
  return countryOpts.html;
}
function locHtml(t, language) {
  const m = marketNow(), code = m.code, opts = countryOptionsHtml(language);
  if (!code) {
    return `<div class="fs98-sec fs100-wide fs102-loc fs102-loc--ask"><p class="fs98-sec__label">${esc(t.locUnknownTitle)}</p><p class="fs98-sub">${esc(t.locUnknownSub)}</p>
      <select class="fs102-loc__sel" data-fs102-country aria-label="${esc(t.locPick)}"><option value="" disabled selected>${esc(t.locPick)}</option>${opts}</select></div>`;
  }
  const name = marketName(code, language), flag = marketFlag(code);
  const sug = m.suggest ? `<div class="fs102-loc__sug" role="group" aria-label="${esc(t.locChange)}"><p class="fs98-sub">${esc(t.locSuggest(marketName(m.suggest, language), name))}</p>
      <div class="fs98-chips"><button type="button" class="fs98-btn fs98-btn--sm" data-fs102-use="${esc(m.suggest)}">${esc(t.locUse(marketName(m.suggest, language)))}</button>
      <button type="button" class="fs98-btn fs98-btn--sm" data-fs102-keep data-fs102-from="${esc(code)}" data-fs102-to="${esc(m.suggest)}">${esc(t.locKeep(name))}</button></div></div>` : '';
  return `<div class="fs98-sec fs100-wide fs102-loc"><div class="fs102-loc__row"><span class="fs102-loc__txt">${esc(t.locLabel)} <b>${flag ? `${esc(flag)} ` : ''}${esc(name)}</b> <span class="fs100-hint">· ${esc(t.locSrc[m.source] || '')}</span></span>
      <select class="fs102-loc__sel" data-fs102-country aria-label="${esc(t.locChange)}"><option value="" disabled selected>${esc(t.locChange)}</option><option value="auto">${esc(t.locAuto)}</option>${opts}</select></div>${sug}</div>`;
}
function wireLoc(h, view, t) {
  const language = lang();
  const done = () => {
    priceBook.clear(); priceVersion++; lastKey = '';   // every price line was for the old country
    renderHub(view);
    const s = view.querySelector('#fs98-hub-status'), c = marketNow().code; if (s && c) s.textContent = t.locSaved(marketName(c, language));
  };
  h.querySelector('[data-fs102-country]')?.addEventListener('change', ev => { const v = ev.target.value; if (!v) return; setMarket(v === 'auto' ? '' : v); done(); });
  h.querySelector('[data-fs102-use]')?.addEventListener('click', ev => { setMarket(ev.currentTarget.dataset.fs102Use); done(); });
  h.querySelector('[data-fs102-keep]')?.addEventListener('click', ev => { const b = ev.currentTarget; dismissSuggestion(b.dataset.fs102From, b.dataset.fs102To); done(); });
}
function wireMore(h, view, t) {
  const say = text => { const s = h.querySelector('#fs98-hub-status'); if (s) s.textContent = text; };
  h.querySelectorAll('[data-fs98-lens]').forEach(b => b.addEventListener('click', () => { toggleLens(b.dataset.fs98Lens); renderHub(view); }));
  h.querySelector('[data-fs98-export]')?.addEventListener('click', () => { exportBackup(); say(t.backupDone); });
  const fileIn = h.querySelector('#fs98-import-input');
  h.querySelector('[data-fs98-import]')?.addEventListener('click', () => fileIn?.click());
  fileIn?.addEventListener('change', async () => {
    const file = fileIn.files?.[0]; if (!file) return;
    try { const n = importBackup(await file.text()); say(t.restoreDone(n)); setTimeout(() => location.reload(), 900); } catch { say(t.restoreBad); }
  });
}

/** The last 7 days: one bar per day (total sugars relative to the highest day), days logged, averages over the days that have amounts, days above the salt reference.
 *  A heavy day is a taller bar, never a failure. Drawn only from two days with an amount (see weekReady). */
function weekHtml(t, log) {
  const wp = weekPulse(log, todayKey());
  if (!weekReady(wp)) return '';
  const loc = isEl() ? 'el' : 'en', narrow = new Intl.DateTimeFormat(loc, { weekday: 'narrow' }), long = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'short' });
  const peak = Math.max(1, ...wp.rows.map(r => r.sugars || 0));
  const days = wp.rows.map(r => {
    const d = new Date(`${r.day}T12:00:00`), pr = progress(r.sugars, peak);
    const label = pr ? `${long.format(d)}: ${t.nut.sugars} ${dec(r.sugars)} g` : r.entries ? `${long.format(d)}: ${t.noAmount}` : long.format(d);
    return `<li class="fs100-day${pr ? ' fs100-day--ok' : r.entries ? ' fs100-day--na' : ''}" role="img" aria-label="${esc(label)}" title="${esc(label)}"><i data-fs-style="height:${pr ? pr.bar : 0}%"></i><span aria-hidden="true">${esc(narrow.format(d))}</span></li>`;
  }).join('');
  const over = wp.rows.filter(r => (r.salt != null && r.salt > LIMITS.salt)).length;
  const bits = [t.weekLogged(wp.daysLogged)];
  if (wp.avgSugars != null) bits.push(t.weekAvgSugar(dec(wp.avgSugars)));
  if (wp.avgSalt != null) bits.push(t.weekAvgSalt(dec(wp.avgSalt)));
  if (over) bits.push(t.weekOver(over));
  return `<div class="fs98-sec fs100-week"><p class="fs98-sec__label">${esc(t.weekTitle)} <span class="fs100-hint">· ${esc(t.weekBars)}</span></p>
    <ul class="fs100-days">${days}</ul>
    <p class="fs98-sub fs100-bits">${esc(bits.join(' · '))}</p>
    <details class="fs99-about"><summary>${esc(t.weekAbout)}</summary><ul class="fs99-notes"><li>${esc(t.weekOnly)}</li></ul></details></div>`;
}

/** The swap list: healthier products to buy next time, each with the product it replaces and its lowest current recorded price (nothing estimated). */
function listHtml(t, list, sum) {
  if (!list.length) return '';
  const rows = list.slice(0, 8).map(it => {
    const e = priceBook.get(it.gtin), line = e?.line;
    const unit = line?.unitPrice > 0 && line.unitBasis ? ` · ${money(line.unitPrice, line.currency)}/${line.unitBasis}` : '';
    const price = line ? ` · ${money(line.price, line.currency)}${line.retailer ? ` · ${line.retailer}` : ''}${line.older ? ` · ${t.listOlder}` : ''}${unit}` : e && !e.failed ? ` · ${t.listNoPrice}` : '';
    const note = ((it.forName ? t.listInstead(it.forName, it.forGrade) : '') + price).replace(/^ · /, '');
    return `<li class="fs100-item"><span class="fs98-grade fs98-grade--${esc(it.grade || 'U')}">${esc(it.grade || '—')}</span><span class="fs100-item__t"><a class="fs99-li__n" href="#/p/${esc(it.code)}">${esc(it.name)}</a><small>${esc(note)}</small></span><button type="button" class="fs99-x" data-fs100-rm="${esc(it.gtin)}" data-fs100-name="${esc(it.name)}" aria-label="${esc(t.listRemove(it.name))}">✕</button></li>`;
  }).join('');
  const lines = [t.listCount(sum.count)];
  if (sum.graded) lines.push(t.listGain(sum.improved, sum.graded, sum.gain));
  if (sum.total != null && sum.current) lines.push(t.listTotal(money(sum.total, sum.currency), sum.current, sum.count));
  if (sum.cheaper) lines.push(t.listCheaper(sum.cheaper));
  if (sum.dearer) lines.push(t.listDearer(sum.dearer));
  return `<div class="fs98-sec fs100-list"><p class="fs98-sec__label">${esc(t.listTitle)}</p><p class="fs98-sub">${esc(lines.join(' · '))}</p>
    ${sum.best?.forGrade ? `<p class="fs98-sub fs100-win">${esc(t.listBest(sum.best.name, sum.best.forGrade, sum.best.grade))}</p>` : ''}
    <ul class="fs99-list fs100-swaps">${rows}</ul>${list.length > 8 ? `<p class="fs99-low">${esc(t.listMore(list.length - 8))}</p>` : ''}<p class="fs99-low">${esc(t.listSub)}</p></div>`;
}

/* 108.7 · Swap impact: the swaps the shopper chose in the Swap Lab, and what the days they made them added up to (swap-tracker-core-v1.mjs).
 * Measured, never assumed: a day counts only when they tapped "Swapped today" or logged the alternative in the check-in. The plan is drawn
 * beside it as a line, never added in. */
const SWX = {
  en: {
    eye: 'Swap impact · measured on the days you swap', title: 'What your swaps added up to',
    sub: 'Tap “Swapped today” when you make a swap, or log the alternative in the check-in. Only those days are counted.',
    range: { 1: 'Today', 7: '7 days', 30: '30 days' }, under: { 1: 'today', 7: 'in the last 7 days', 30: 'in the last 30 days' },
    less: 'less', more: 'more', none: r => (r === 1 ? 'No swap marked yet today.' : 'No swap marked in this period yet.'),
    plan: v => `Your plan: ${v}`, made: (n, d) => `${n} swap${n === 1 ? '' : 's'} made on ${d} day${d === 1 ? '' : 's'}`,
    ofPlan: p => `${p}% of your plan`, cubes: n => `≈ ${n} sugar cube${n === 1 ? '' : 's'} (4 g each)`,
    ri: (p, k) => `${p}% of a day’s ${k} reference intake`, year: (v, k) => `At your plan: ${v} ${k} a year`,
    bars: 'Each bar is a day you swapped; the dashed line is your plan for an average day.', barDay: (d, v) => `${d}: ${v}`, barNone: d => `${d}: no swap`,
    swappedToday: 'Swapped today', swappedDone: 'Swapped today ✓', logged: 'Logged in check-in ✓', compare: 'Compare',
    pattern: (a, u, f) => `${a} ${u} · ${f}× a week`, each: v => `${v} each time`, since: d => `since ${d}`,
    remove: n => `Stop tracking “${n}”`, removed: n => `Stopped tracking “${n}”.`, marked: n => `Marked “${n}” as swapped today.`, unmarked: n => `Unmarked “${n}” for today.`,
    streak: n => `${n}-day swap streak`, teaser: 'Track a swap from any product’s Swap Lab to see here what it adds up to, day by day.',
    about: 'How this is counted',
    notes: ['A day counts when you tap “Swapped today” (your usual portion is used) or log the alternative in the check-in (the logged amount is used).',
      'The change is (alternative − original) × amount ÷ 100, only for nutrients both packs report. Missing is never treated as zero.',
      'Reference intakes: EU Regulation 1169/2011 (sugars 90 g, salt 6 g, saturated fat 20 g, energy 2,000 kcal). Not a health assessment.',
      'Stored only on this device, and included in your backup.'],
    nut: { sugars: 'sugars', salt: 'salt', saturatedFat: 'saturated fat', kcal: 'energy', protein: 'protein', fiber: 'fibre' },
  },
  el: {
    eye: 'Αντίκτυπος αλλαγών · μετριέται τις μέρες που αλλάζεις', title: 'Τι πέτυχαν οι αλλαγές σου',
    sub: 'Πάτα «Το άλλαξα σήμερα» όταν κάνεις την αλλαγή ή κατέγραψε την εναλλακτική στο check-in. Μετράνε μόνο αυτές οι μέρες.',
    range: { 1: 'Σήμερα', 7: '7 ημέρες', 30: '30 ημέρες' }, under: { 1: 'σήμερα', 7: 'τις τελευταίες 7 ημέρες', 30: 'τις τελευταίες 30 ημέρες' },
    less: 'λιγότερα', more: 'περισσότερα', dir: { sugars: ['λιγότερα', 'περισσότερα'], saturatedFat: ['λιγότερα', 'περισσότερα'], salt: ['λιγότερο', 'περισσότερο'], kcal: ['λιγότερη', 'περισσότερη'], protein: ['λιγότερη', 'περισσότερη'], fiber: ['λιγότερες', 'περισσότερες'] }, none: r => (r === 1 ? 'Δεν έχεις σημειώσει αλλαγή σήμερα.' : 'Δεν έχεις σημειώσει αλλαγή σε αυτό το διάστημα.'),
    plan: v => `Το πλάνο σου: ${v}`, made: (n, d) => `${n} ${n === 1 ? 'αλλαγή' : 'αλλαγές'} σε ${d} ${d === 1 ? 'ημέρα' : 'ημέρες'}`,
    ofPlan: p => `${p}% του πλάνου σου`, cubes: n => `≈ ${n} ${n === 1 ? 'κύβος' : 'κύβοι'} ζάχαρης (4 g ο καθένας)`,
    ri: (p, k) => `${p}% της ημερήσιας πρόσληψης αναφοράς (${k})`, year: (v, k) => `Με το πλάνο σου: ${v} ${k} τον χρόνο`,
    bars: 'Κάθε στήλη είναι μια μέρα που άλλαξες· η διακεκομμένη γραμμή είναι το πλάνο σου για μια μέση μέρα.', barDay: (d, v) => `${d}: ${v}`, barNone: d => `${d}: καμία αλλαγή`,
    swappedToday: 'Το άλλαξα σήμερα', swappedDone: 'Άλλαξε σήμερα ✓', logged: 'Καταγράφηκε στο check-in ✓', compare: 'Σύγκριση',
    pattern: (a, u, f) => `${a} ${u} · ${f}× την εβδομάδα`, each: v => `${v} κάθε φορά`, since: d => `από ${d}`,
    remove: n => `Διακοπή παρακολούθησης «${n}»`, removed: n => `Σταμάτησε η παρακολούθηση «${n}».`, marked: n => `Σημειώθηκε η αλλαγή «${n}» για σήμερα.`, unmarked: n => `Αφαιρέθηκε η αλλαγή «${n}» για σήμερα.`,
    streak: n => `${n} ${n === 1 ? 'ημέρα' : 'ημέρες'} αλλαγών στη σειρά`, teaser: 'Ξεκίνα να παρακολουθείς μια αλλαγή από το Εργαστήριο αλλαγών ενός προϊόντος και θα βλέπεις εδώ τι κερδίζεις, μέρα με τη μέρα.',
    about: 'Πώς μετράμε',
    notes: ['Μια μέρα μετράει όταν πατάς «Το άλλαξα σήμερα» (χρησιμοποιείται η συνηθισμένη σου ποσότητα) ή καταγράφεις την εναλλακτική στο check-in (χρησιμοποιείται η ποσότητα που κατέγραψες).',
      'Η διαφορά είναι (εναλλακτική − αρχικό) × ποσότητα ÷ 100, μόνο για θρεπτικά που αναφέρουν και οι δύο συσκευασίες. Ό,τι λείπει δεν μετράει ποτέ ως μηδέν.',
      'Προσλήψεις αναφοράς: Κανονισμός ΕΕ 1169/2011 (σάκχαρα 90 g, αλάτι 6 g, κορεσμένα 20 g, ενέργεια 2.000 kcal). Δεν είναι αξιολόγηση υγείας.',
      'Αποθηκεύεται μόνο σε αυτή τη συσκευή και περιλαμβάνεται στο αντίγραφο ασφαλείας.'],
    nut: { sugars: 'σάκχαρα', salt: 'αλάτι', saturatedFat: 'κορεσμένα λιπαρά', kcal: 'ενέργεια', protein: 'πρωτεΐνη', fiber: 'φυτικές ίνες' },
  },
};
const SWAP_ORDER = ['sugars', 'saturatedFat', 'salt', 'kcal', 'fiber', 'protein'];
let swapRange = 7;
const getTracked = () => validSwaps(readJSON(TRACK_KEY, []));
/** Rounded for reading: 1.08 kg, 252 g, 3.6 g, 0.23 g, 996 kcal. */
function swapAmount(n, key) {
  const a = Math.abs(n), loc = isEl() ? 'el-GR' : 'en-GB', f = d => new Intl.NumberFormat(loc, { maximumFractionDigits: d }).format;
  if (key === 'kcal') return `${f(0)(Math.round(a))} kcal`;
  if (a >= 1000) return `${f(a >= 10000 ? 1 : 2)(a / 1000)} kg`;
  if (a > 0 && a < 0.01) return `<${f(2)(0.01)} g`;
  return `${f(a >= 10 ? 0 : a >= 1 ? 1 : 2)(a)} g`;
}
const signed = (n, key) => (Math.abs(n) < 1e-9 ? swapAmount(0, key) : (n < 0 ? '−' : '+') + swapAmount(n, key));
/** The nutrient the card leads with: the largest planned change as a share of its reference intake (sugars on a tie). */
function swapLead(swaps) {
  const pace = yearPace(swaps);
  let best = null, score = -1;
  for (const k of SWAP_ORDER) {
    const v = pace[k]; if (!Number.isFinite(v) || Math.abs(v) < 1e-9) continue;
    const ri = REFERENCE_INTAKE[k] || null, s = ri ? Math.abs(v) / ri : 0;
    if (s > score + 1e-9) { best = k; score = s; }
  }
  return best || SWAP_ORDER.find(k => swaps.some(s => s.per100?.[k])) || null;
}

function swapsHtml(log, hasRecords) {
  const x = SWX[lang()], swaps = getTracked(), td = todayKey();
  if (!swaps.length) return hasRecords ? `<div class="fs98-sec fs108-teaser"><p class="fs98-sub">${esc(x.teaser)}</p></div>` : '';
  const win = impactWindow(swaps, log, td, 30), range = [1, 7, 30].includes(swapRange) ? swapRange : 7;
  const rows = win.rows.slice(-range), sum = (pick, k) => rows.reduce((s, r) => s + (r[pick][k] ?? 0), 0);
  const lead = swapLead(swaps), gainDir = lead === 'protein' || lead === 'fiber' ? 1 : -1;   // the direction drawn as a gain: less sugars, salt, fat, energy; more protein, fibre
  const actual = lead ? sum('actual', lead) : 0, plan = lead ? sum('plan', lead) : 0;
  const occurrences = rows.reduce((s, r) => s + r.made, 0), active = rows.filter(r => r.made).length;
  const streak = swapStreak(swaps, log, td), pace = yearPace(swaps);
  const leadName = lead ? x.nut[lead] : '';
  const tone = lead ? changeTone(lead, actual) : 'same';
  const share = lead && REFERENCE_INTAKE[lead] ? Math.abs(actual) / range / REFERENCE_INTAKE[lead] * 100 : null;   // average day, as a share of a day's reference intake
  const pct = share == null || share === 0 ? '' : share >= 1 ? String(Math.round(share)) : '<1';
  const ofPlan = plan && Math.sign(plan) === Math.sign(actual) ? Math.round(actual / plan * 100) : null;
  const cubes = lead === 'sugars' && actual < 0 ? sugarCubes(-actual) : 0;

  const tabs = [1, 7, 30].map(r => `<button type="button" class="fs108-tab" data-fs108-range="${r}" aria-pressed="${r === range}">${esc(x.range[r])}</button>`).join('');
  const hero = actual
    ? `<p class="fs108-big fs108-big--${esc(tone)}"><span class="fs108-num">${esc(signed(actual, lead))}</span> <span class="fs108-word">${esc((x.dir?.[lead] || [x.less, x.more])[actual < 0 ? 0 : 1])} ${esc(leadName)}</span></p>
       <p class="fs108-meta">${esc(x.under[range])} · ${esc(x.made(occurrences, active))}${ofPlan != null ? ` · ${esc(x.ofPlan(ofPlan))}` : ''}</p>
       ${pct ? `<p class="fs108-ri"><span class="fs108-ri__bar" data-fs-style="--fs108-w:${Math.min(100, share).toFixed(1)}%"></span><span>${esc(x.ri(pct, leadName))}${range > 1 ? ` · ${esc(isEl() ? 'μέσος όρος ημέρας' : 'average day')}` : ''}</span></p>` : ''}
       ${cubes ? `<p class="fs108-cubes"><span aria-hidden="true">${'<i></i>'.repeat(Math.min(cubes, 12))}${cubes > 12 ? '<b>…</b>' : ''}</span>${esc(x.cubes(cubes))}</p>` : ''}`
    : `<p class="fs108-big fs108-big--same"><span class="fs108-num">0</span> <span class="fs108-word">${esc(x.none(range))}</span></p>
       ${plan ? `<p class="fs108-meta">${esc(x.plan(`${signed(plan, lead)} ${leadName} ${x.under[range]}`))}</p>` : ''}`;

  // Bars: the last 14 days (30 in the month view) of the lead nutrient's measured change; the dashed line is the plan for an average day.
  const barRows = win.rows.slice(range === 30 ? -30 : -14), loc = isEl() ? 'el' : 'en-GB';
  const dayName = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short' });
  const gains = barRows.map(r => Math.max(0, gainDir * (r.actual[lead] ?? 0)));
  const planDayVal = lead ? Math.max(0, gainDir * (win.rows.at(-1).plan[lead] ?? 0)) : 0;
  const peak = Math.max(planDayVal * 1.25, ...gains, 1e-9);
  const bars = barRows.map((r, i) => {
    const g = gains[i], d = dayName.format(new Date(`${r.day}T12:00:00`));
    const label = g ? x.barDay(d, `${signed(r.actual[lead], lead)} ${leadName}`) : x.barNone(d);
    return `<li class="fs108-bar${r.day === td ? ' fs108-bar--today' : ''}${g ? '' : ' fs108-bar--none'}" title="${esc(label)}"><i data-fs-style="--fs108-h:${(g / peak * 100).toFixed(1)}%"></i></li>`;
  }).join('');
  const chart = lead ? `<div class="fs108-chart" role="img" aria-label="${esc(x.bars)}"><ol class="fs108-bars" data-fs-style="--fs108-n:${barRows.length}">${bars}</ol>${planDayVal ? `<span class="fs108-planline" data-fs-style="--fs108-p:${(planDayVal / peak * 100).toFixed(1)}%" aria-hidden="true"></span>` : ''}</div><p class="fs99-low">${esc(x.bars)}</p>` : '';

  const chips = SWAP_ORDER.filter(k => k !== lead).map(k => [k, sum('actual', k)]).filter(([, v]) => Math.abs(v) >= 0.005)
    .map(([k, v]) => `<span class="fs108-chip fs108-chip--${esc(changeTone(k, v))}">${esc(x.nut[k])} <b>${esc(signed(v, k))}</b></span>`).join('');
  const yearLine = lead && Number.isFinite(pace[lead]) && Math.abs(pace[lead]) > 1e-9 ? `<p class="fs108-year">${esc(x.year(signed(pace[lead], lead), leadName))}</p>` : '';

  const dates = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' });
  const items = swaps.map(s => {
    const o = occurrence(s, td, log.filter(e => e.day === td)), logged = o?.source === 'logged', done = !!o;
    const each = lead && s.per100[lead] ? occurrenceDelta(s, s.amount)[lead] : null;
    const name = `${s.orig.name} → ${s.alt.name}`;
    const g = l => `<span class="fs98-grade fs98-grade--${esc(l || 'U')}">${esc(l || '—')}</span>`;
    return `<li class="fs108-swap${done ? ' fs108-swap--done' : ''}">
      <span class="fs108-grades" aria-hidden="true">${g(s.orig.grade)}<span class="fs108-arrow">→</span>${g(s.alt.grade)}</span>
      <span class="fs108-swap__t"><a href="#/compare/${esc(s.orig.code)}/${esc(s.alt.code)}" title="${esc(x.compare)}"><span class="fs108-from">${esc(s.orig.name)}</span> <span aria-hidden="true">→</span><span class="sr"> → </span> <strong>${esc(s.alt.name)}</strong></a>
        <small>${esc(x.pattern(dec(s.amount), s.basis, s.frequency))}${each != null && Math.abs(each) > 1e-9 ? ` · ${esc(x.each(`${signed(each, lead)} ${leadName}`))}` : ''} · ${esc(x.since(dates.format(new Date(`${s.start}T12:00:00`))))}</small></span>
      <span class="fs108-swap__a">${logged ? `<span class="fs108-done">${esc(x.logged)}</span>` : `<button type="button" class="fs98-btn fs98-btn--sm fs108-toggle" data-fs108-done="${esc(s.id)}" data-fs108-name="${esc(name)}" aria-pressed="${done}">${esc(done ? x.swappedDone : x.swappedToday)}</button>`}
        <button type="button" class="fs99-x" data-fs108-rm="${esc(s.id)}" data-fs108-name="${esc(name)}" aria-label="${esc(x.remove(name))}">✕</button></span></li>`;
  }).join('');

  return `<div class="fs98-sec fs108-impact fs108-impact--${esc(tone)}">
    <div class="fs108-head"><div><p class="fs98-eyebrow">${esc(x.eye)}</p><h3 class="fs98-title fs108-title">${esc(x.title)}</h3></div>${streak > 0 ? `<span class="fs98-badge fs98-badge--good fs108-streak">${esc(x.streak(streak))}</span>` : ''}</div>
    <div class="fs108-tabs" role="group" aria-label="${esc(x.title)}">${tabs}</div>
    <div class="fs108-hero" aria-live="polite">${hero}</div>
    ${chart}
    ${chips ? `<p class="fs108-chips">${chips}</p>` : ''}
    ${yearLine}
    <ul class="fs108-swaps">${items}</ul>
    <details class="fs99-about"><summary>${esc(x.about)}</summary><ul class="fs99-notes">${x.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul><p class="fs99-low">${esc(x.sub)}</p></details>
  </div>`;
}

function wireSwaps(h, view, after) {
  const x = SWX[lang()];
  h.querySelectorAll('[data-fs108-range]').forEach(b => b.addEventListener('click', () => {
    swapRange = Number(b.dataset.fs108Range); renderHub(view);
    view.querySelector(`[data-fs108-range="${swapRange}"]`)?.focus({ preventScroll: true });
  }));
  h.querySelectorAll('[data-fs108-done]').forEach(b => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true', id = b.dataset.fs108Done;
    if (!writeJSON(TRACK_KEY, markSwapped(getTracked(), id, todayKey(), on))) return;
    after(on ? x.marked(b.dataset.fs108Name) : x.unmarked(b.dataset.fs108Name));
    view.querySelector(`[data-fs108-done="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }));
  h.querySelectorAll('[data-fs108-rm]').forEach(b => b.addEventListener('click', () => {
    if (writeJSON(TRACK_KEY, untrackSwap(getTracked(), b.dataset.fs108Rm))) after(x.removed(b.dataset.fs108Name));
  }));
}

function renderHub(view) {
  const records = readAllRecords(), log = getDailyLog(), list = getList(), t = tr(), el = isEl();
  const welcome = !records.size && !log.length && !list.length && !getTracked().length;
  let hub = view.querySelector('.fs98-hub');
  if (!hub) { hub = document.createElement('section'); hub.className = 'fs98-hub'; }
  const studio = view.querySelector(':scope > .view > .fs-studio');
  if (studio && studio.nextElementSibling !== hub) studio.after(hub);
  else if (!hub.isConnected) view.prepend(hub);
  hub.setAttribute('aria-label', t.hubTitle);
  hub.classList.toggle('fs100-welcome', welcome);
  document.documentElement.toggleAttribute('data-fs104-returning', records.size > 0);   // 104: Home opens on their own foods (see daily-v98.css)
  if (!hub.dataset.fs104) { hub.dataset.fs104 = '1'; hub.classList.add('fs104-in'); setTimeout(() => hub.classList.remove('fs104-in'), 1400); }   // the dials fill once, on arrival
  const open = hub.querySelector('details.fs98-more')?.open ? ' open' : '';

  // 100: a new phone or cleared storage: a compact welcome that still offers My Lens and Restore backup (before, the whole hub was removed and both were unreachable)
  if (welcome) {
    paint(hub, `<div class="fs98-head"><div><p class="fs98-eyebrow">${esc(t.hubEye)}</p><h2 class="fs98-title">${esc(t.hubTitle)}</h2><p class="fs98-sub">${esc(t.welcomeSub)}</p></div></div>
      ${locHtml(t, lang())}${moreHtml(t, el, open)}<p class="fs98-status" id="fs98-hub-status" role="status" aria-live="polite"></p>`, h => { wireMore(h, view, t); wireLoc(h, view, t); });
    return;
  }

  const savedRows = [...records.values()].filter(r => r.saved);
  const recentRows = [...records.values()].sort((a, b) => b.at - a.at).slice(0, 6);
  const abCount = savedRows.filter(r => ['A', 'B'].includes(safeGrade(r.product))).length;
  const td = todayKey(), todayRows = log.filter(x => x.day === td), di = dayIntake(todayRows);
  const streak = computeStreak(log.map(x => x.day), td), aboutOpen = !!hub.querySelector('details.fs99-about')?.open;
  const priceMap = new Map(); for (const [k, v] of priceBook) if (v.line) priceMap.set(k, v.line);
  if (list.length) wantPrices(list);
  const sum = listSummary(list, priceMap);

  const chips = recentRows.length
    ? recentRows.map(r => { const p = r.product, g = safeGrade(p), label = p.name || p.barcode;
        return `<button type="button" class="fs98-chip fs98-chip--log" data-fs98-log="${esc(r.key)}" title="${esc(label)}">${g ? `<span class="fs98-grade fs98-grade--${esc(g)}">${esc(g)}</span>` : ''}<span class="fs98-chip__txt">+ ${esc(label)}</span></button>`; }).join('')
    : `<span class="fs98-sub">${esc(t.quickLogEmpty)}</span>`;
  const pickRec = picker?.where === 'hub' ? records.get(picker.gtin) : null;
  if (picker?.where === 'hub' && !pickRec) picker = null;

  /* 104: the hub opens on the day itself: the date in words, the four dials, then the foods to tap. The two boxes of counts (often "0" and "0") became one line,
   * a streak is shown once there is one, and the country row moved under the lists: it is a setting. It stays on top only while it asks a question
   * (no country known, or the phone's clock and the connection disagree). */
  const mk = marketNow(), locTop = !mk.code || !!mk.suggest;
  const dateWords = new Intl.DateTimeFormat(el ? 'el' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  paint(hub, `
    <div class="fs98-head">
      <div><p class="fs98-eyebrow">${esc(t.hubEye)}</p><h2 class="fs98-title">${esc(t.hubTitle)}</h2><p class="fs98-sub">${esc(t.hubSub)}</p></div>
      ${streak > 0 ? `<span class="fs98-badge fs98-badge--good fs104-streak">${esc(t.streak)}: ${esc(t.streakDays(streak))}</span>` : ''}
    </div>
    <p class="fs104-meta"><time datetime="${esc(td)}">${esc(dateWords)}</time><span>${esc(t.summary(di.entries, savedRows.length, abCount))}</span></p>
    ${locTop ? locHtml(t, lang()) : ''}
    ${intakeHtml(t, di, aboutOpen)}
    ${swapsHtml(log, records.size > 0)}
    <div class="fs98-sec fs100-wide fs104-quick"><p class="fs98-sec__label">${esc(t.quickLogLabel)}</p><div class="fs98-chips fs104-scroller">${chips}</div>${pickRec ? pickerHtml(pickRec.product) : ''}<p class="fs98-status" id="fs98-hub-status" role="status" aria-live="polite"></p></div>
    ${todayListHtml(t, todayRows)}
    ${weekHtml(t, log)}
    ${listHtml(t, list, sum)}
    ${locTop ? '' : locHtml(t, lang())}
    ${moreHtml(t, el, open)}`, h => {
    wireMore(h, view, t); wireLoc(h, view, t);
    const after = msg => { renderHub(view); const s = view.querySelector('#fs98-hub-status'); if (s) s.textContent = msg; };
    h.querySelectorAll('[data-fs98-log]').forEach(b => b.addEventListener('click', () => {
      const key = b.dataset.fs98Log;
      if (!records.get(key)?.product) return;
      picker = picker?.where === 'hub' && picker.gtin === key ? null : { gtin: key, where: 'hub', focus: true };   // a second tap on the same food closes the amounts
      renderHub(view);
    }));
    wirePicker(h.querySelector('.fs99-pick'), pickRec?.product, after);
    h.querySelectorAll('[data-fs99-rm]').forEach(b => b.addEventListener('click', () => { if (removeDailyLog(Number(b.dataset.fs99Rm), b.dataset.fs99Key)) after(t.removedMsg(b.dataset.fs99Name)); }));
    h.querySelectorAll('[data-fs100-rm]').forEach(b => b.addEventListener('click', () => { writeJSON(LIST_KEY, listRemove(getList(), b.dataset.fs100Rm)); after(t.listRemovedMsg(b.dataset.fs100Name)); }));
    wireSwaps(h, view, after);
  });
}

let trustRetry = 0;
function renderProductTrust(view, code) {
  const anchor = view.querySelector('.report__main') || view.querySelector('.report');
  if (!anchor) return;
  // 100: a shared link has no history row yet: fall back to the app's own snapshot of the record, and look again for a few seconds while the app writes it
  const rec = newestDailyRecord(readAllRecords().get(recordKey(code)), snapshotRecord(code));
  if (!rec?.product) {
    view.querySelectorAll(`.fs98-trust:not([data-code="${code}"])`).forEach(n => n.remove());
    if (trustRetry++ < 10) setTimeout(schedule, 500);
    return;
  }
  trustRetry = 0;
  const p = rec.product, t = tr(), el = isEl(), unit = p.basis === 'ml' ? 'ml' : 'g';
  let dq = null; try { dq = dataQuality(p); } catch {}
  const aud = auditProduct(p, dq), pct = Math.round((aud.have / aud.total) * 100);
  const badge = aud.tier === 'high' ? 'good' : aud.tier === 'med' ? 'warn' : 'bad';
  const label = aud.tier === 'high' ? t.confHigh : aud.tier === 'med' ? t.confMed : t.confLow;
  const desc = aud.tier === 'high' ? (p.labelPhoto ? t.confHighLabel : t.confHighDesc) : aud.tier === 'med' ? t.confMedDesc : t.confLowDesc;
  // where the grade comes from, in one word: published, calculated from the record, estimated from similar products, or your own label photo
  let src = 'none';
  try { const a = assessGrade(p), qk = globalThis.__fs85quick?.get(code); src = provenance({ status: a?.status, grade: a?.grade, quick: qk && qk.state !== 'loading' ? qk.kind : null, label: !!p.labelGrade }); } catch {}

  const sourceDate = typeof p.sourceModified === 'number' && p.sourceModified > 0 && p.sourceModified <= Date.now() + 86400000 ? new Date(p.sourceModified) : null;
  const checks = [];
  if (p.labelPhoto) checks.push({ tone: 'good', text: t.labelNote });
  aud.reasons.forEach(text => checks.push({ tone: 'bad', text }));                       // the app's own (translated) reasons
  const e = aud.energy;
  if (e?.skip) checks.push({ tone: 'soft', text: e.skip === 'alcohol' ? t.skipAlcohol : t.skipPolyols });
  else if (e) checks.push({ tone: e.ok ? 'good' : 'warn', text: e.ok ? t.energyOk(Math.round(e.rep), Math.round(e.est)) : (e.dir === 'high' ? t.energyHigh : t.energyLow)(Math.round(e.rep), Math.round(e.est)) });
  if (aud.n.sugars != null && dq?.state !== 'blocked' && confirmedBasis(p) && !p.nutritionEstimated) {
    const scale = sugarScale(p, ns23Kinds(p));
    const level = el ? { low: 'Χαμηλά', medium: 'Μέτρια', high: 'Υψηλά' } : { low: 'Low', medium: 'Medium', high: 'High' };
    const number = aud.n.sugars.toLocaleString(el ? 'el' : 'en', { maximumFractionDigits: 3 });
    const text = number + (el ? ' g συνολικά σάκχαρα ανά 100 ' : ' g total sugars per 100 ') + unit;
    checks.push({ tone: scale?.level === 'high' ? 'warn' : scale?.level === 'low' ? 'good' : 'soft',
      text: scale ? level[scale.level] + ' · ' + text : text, sugarSource: !!scale });
  }
  if (aud.n.salt != null) checks.push({ tone: aud.n.salt > 1.5 ? 'warn' : 'good', text: t.ctxSalt(r1(aud.n.salt), Math.round((aud.n.salt / 5) * 100), unit) });
  if ([1, 2, 3, 4].includes(Number(p.nova))) checks.push({ tone: Number(p.nova) === 4 ? 'warn' : 'good', text: t.ctxNova(Number(p.nova)) });

  const lensIds = getLenses(), priorityChoice = localPriorityChoice(p, lensIds);
  const lensBadges = lensIds.map(id => {
    const def = LENSES.find(l => l.id === id); if (!def) return '';
    const v = dq?.state === 'usable' && !p.labelPhoto && confirmedBasis(p) && !p.nutritionEstimated && !(id === 'highFiber' && p.basis !== 'g') ? lensVerdict(id, p) : null;
    return `<span class="fs98-badge ${v === true ? 'fs98-badge--good' : v === false ? 'fs98-badge--warn' : 'fs98-badge--soft'}" title="${esc(el ? def.ruleEl : def.ruleEn)}">${v === true ? '✓' : v === false ? '×' : '?'} ${esc(el ? def.el : def.en)}</span>`;
  }).join('');
  const pinned = getCompareList().some(x => sameFood(x.barcode, code));
  const logged = getDailyLog().some(x => x.day === todayKey() && sameFood(x.barcode, code));
  const openPick = picker?.where === 'product' && picker.gtin === recordKey(code);

  let card = view.querySelector(`.fs98-trust[data-code="${code}"]`);
  if (!card) {
    view.querySelectorAll('.fs98-trust').forEach(n => n.remove());
    card = document.createElement('section'); card.className = 'fs98-trust'; card.dataset.code = code;
    const hero = anchor.querySelector('.hero'), swap = anchor.querySelector('.fsi-product-switch'); if (swap || hero) (swap || hero).after(card); else anchor.prepend(card);
  }
  card.setAttribute('aria-label', t.trustEye);
  paint(card, `
    <div class="fs98-head">
      <div><p class="fs98-eyebrow">${esc(t.trustEye)}</p><p class="fs98-sub">${esc(desc)}</p></div>
      <span class="fs98-badge fs98-badge--${badge}">${esc(label)}</span>
    </div>
    <p class="fs100-srcline"><span class="fs98-stat__k">${esc(t.srcLabel)}</span><span class="fs98-badge fs100-src fs100-src--${esc(src)}" title="${esc(t.srcTip[src])}">${esc(t.src[src])}</span></p>
    <p class="fs98-sub">${esc(t.sourceUpdated)}: ${esc(sourceDate && Number.isFinite(sourceDate.getTime()) ? sourceDate.toLocaleDateString(el ? 'el-GR' : 'en-GB') : t.unknownDate)}</p>
    <div><span class="fs98-stat__k">${esc(t.compLabel(aud.have, aud.total))}${aud.missing.length ? ' · ' + esc(t.missingList(aud.missing.map(k => t.fields[k] || k))) : ''}</span><div class="fs98-meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i data-fs-style="width:${pct}%"></i></div></div>
    <ul class="fs98-checks">${checks.map(c => `<li><span class="fs98-dot ${c.tone === 'warn' ? 'fs98-dot--warn' : c.tone === 'bad' ? 'fs98-dot--bad' : c.tone === 'soft' ? 'fs98-dot--soft' : ''}"></span><span>${esc(c.text)}${c.sugarSource ? ` · <a href="${SUGAR_SOURCE}" target="_blank" rel="noopener noreferrer">${el ? "Όρια ΗΒ ανά 100" : "UK per-100 guide"}</a>` : ""}</span></li>`).join('')}</ul>
    ${lensBadges ? `<div class="fs98-sec"><div class="fs98-chips">${lensBadges}</div></div>` : ''}
    ${priorityChoice ? `<div class="fs98-sec"><p class="fs98-sec__label">${esc(t.priorityTitle)}</p><p><strong>${esc(priorityChoice.product.name)}</strong> · ${esc(priorityChoice.gained.map(id=>LENSES.find(l=>l.id===id)?.[el?'el':'en']).filter(Boolean).join(' · '))}</p><a class="fs98-btn fs98-btn--sm" href="#/compare/${esc(p.barcode)}/${esc(priorityChoice.product.barcode)}" data-fsi-candidate="${esc(priorityChoice.product.barcode)}">${esc(t.priorityCompare)}</a><p class="fs98-sub">${esc(t.priorityFrom)}</p></div>` : ''}
    <div class="fs98-foot">
      <div class="fs98-chips">
        <button type="button" class="fs98-btn fs98-btn--sm" data-fs98-had aria-pressed="${logged}" aria-expanded="${openPick}">${esc(logged ? t.hadTodayDone : t.hadToday)}</button>
        <button type="button" class="fs98-btn fs98-btn--sm" data-fs98-pin aria-pressed="${pinned}">${esc(pinned ? t.pinnedCompare : t.pinCompare)}</button>
      </div>
      <span>${esc(t.allergyNote)}</span>
    </div>
    ${openPick ? pickerHtml(p) : ''}
    <p class="fs98-status" id="fs99-prod-status" role="status" aria-live="polite"></p>`, c => {
    const after = msg => { renderProductTrust(view, code); const s = view.querySelector('#fs99-prod-status'); if (s) s.textContent = msg; };
    c.querySelector('[data-fs98-had]')?.addEventListener('click', () => { picker = openPick ? null : { gtin: recordKey(code), where: 'product', focus: true }; renderProductTrust(view, code); });
    wirePicker(c.querySelector('.fs99-pick'), p, after);
    c.querySelector('[data-fs98-pin]')?.addEventListener('click', () => { toggleCompare(p); renderProductTrust(view, code); renderTray(); });
  });
}

function renderTray() {
  const list = getCompareList(), t = tr();
  let tray = document.getElementById('fs98-tray');
  if (!tray && !list.length) return;
  if (!tray) { tray = document.createElement('div'); tray.id = 'fs98-tray'; tray.className = 'fs98-tray'; tray.setAttribute('role', 'region'); document.body.append(tray); }
  tray.hidden = list.length === 0;
  if (!list.length) return;
  tray.setAttribute('aria-label', t.cmpTitle);
  paint(tray, `<span class="fs98-tray__label">${esc(t.trayCount(list.length))}</span><button type="button" class="fs98-tray__go" data-fs98-open-cmp>${esc(t.trayOpen)}</button><button type="button" class="fs98-tray__clear" data-fs98-clear-cmp>${esc(t.trayClear)}</button>`, h => {
    h.querySelector('[data-fs98-open-cmp]')?.addEventListener('click', openCompareModal);
    h.querySelector('[data-fs98-clear-cmp]')?.addEventListener('click', () => { writeJSON(COMPARE_KEY, []); closeModal(); renderTray(); schedule(); });
  });
}

let opener = null;
function closeModal() {
  const modal = document.getElementById('fs98-modal');
  if (modal && !modal.hidden) { modal.hidden = true; modal.replaceChildren(); opener?.focus?.(); opener = null; }
}
function openCompareModal() {
  const records = readAllRecords();
  const list = getCompareList().map(pin => {
    const current = newestDailyRecord(records.get(recordKey(pin.barcode)), snapshotRecord(pin.barcode));
    return current?.product ? { ...compareSnapshot(current.product), barcode: pin.barcode } : { ...pin, comparable: false, basis: null };
  }); if (!list.length) return;
  const t = tr(), el = isEl(), active = getLenses();
  let modal = document.getElementById('fs98-modal');
  const wasClosed = !modal || modal.hidden;
  if (!modal) {
    modal = document.createElement('div'); modal.id = 'fs98-modal'; modal.className = 'fs98-modal';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
    modal.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      if (e.key !== 'Tab') return;                                                             // keep the focus inside the dialog
      const f = [...modal.querySelectorAll('button, a[href], input, select, summary')].filter(n => !n.disabled && n.getClientRects().length); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }
  if (wasClosed) opener = document.activeElement;
  modal.hidden = false;
  modal.setAttribute('aria-label', t.cmpTitle);
  const best = (k, f) => compareMetricBest(list, k, f);
  const minSugar = best('sugars', Math.min), minSalt = best('salt', Math.min), minKcal = best('kcal', Math.min), maxProt = best('protein', Math.max), maxFiber = best('fiber', Math.max);
  const mixed = new Set(list.map(x => x.basis)).size > 1;   // a food (per 100 g) beside a drink (per 100 ml): no column is "best"
  const win = (v, b) => (!mixed && b != null && v === b ? 'fs98-win' : '');
  const row = (head, cell) => `<tr><th>${esc(head)}</th>${list.map(x => `<td class="${cell(x)[0]}">${cell(x)[1]}</td>`).join('')}</tr>`;

  const sugarDelta = equalAmountDifference(list, 'sugars');
  modal.innerHTML = `
    <div class="fs98-modal__box">
      <div class="fs98-head"><div><h2 class="fs98-title">${esc(t.cmpTitle)}</h2><p class="fs98-sub">${esc(t.cmpSub)}</p></div><button type="button" class="fs98-btn fs98-btn--sm" data-fs98-close-cmp>${esc(t.cmpClose)}</button></div>
      ${mixed ? `<p class="fs98-sub fs100-mixed" role="note">${esc(t.mixedBasis)}</p>` : ''}
      ${!mixed && list.some(x => !x.comparable) ? `<p class="fs98-sub" role="note">${esc(t.compareUncertain)}</p>` : ''}
      ${sugarDelta != null ? `<p class="fs98-sub">${esc(t.equalSwap(dec(Math.abs(sugarDelta)), list[0].basis))}</p>` : ''}
      <div class="fs98-table-wrap"><table class="fs98-table">
        <thead><tr><th>${esc(t.colMetric)}</th>${list.map(x => `<th><a href="#/p/${esc(x.barcode)}">${esc(x.name)}</a>${x.brand ? `<br><small>${esc(x.brand)}</small>` : ''}<br><small class="fs100-basis">${esc(t.perBasis[x.basis] || (el ? 'Άγνωστη βάση' : 'Unknown basis'))}</small><br><button type="button" class="fs98-btn fs98-btn--sm" data-fs98-rm="${esc(x.barcode)}">${esc(t.cmpRemove)}</button></th>`).join('')}</tr></thead>
        <tbody>
          ${row(t.mGrade, x => ['', `<span class="fs98-grade fs98-grade--${esc(x.grade || 'U')}">${esc(x.grade || '—')}</span>`])}
          ${row(t.mNova, x => ['', x.nova != null ? `NOVA ${esc(x.nova)}` : '—'])}
          ${row(t.mKcal, x => [win(x.kcal, minKcal), x.kcal != null ? Math.round(x.kcal).toLocaleString(el ? 'el' : 'en') : '—'])}
          ${row(t.mSugar, x => [win(x.sugars, minSugar), x.sugars != null ? `${dec(r1(x.sugars))} (${dec(r1(x.sugars / 4))})` : '—'])}
          ${row(t.mProt, x => [win(x.protein, maxProt), x.protein != null ? dec(r1(x.protein)) : '—'])}
          ${row(t.mFiber, x => [win(x.fiber, maxFiber), x.fiber != null ? dec(r1(x.fiber)) : '—'])}
          ${row(t.mSalt, x => [win(x.salt, minSalt), x.salt != null ? x.salt.toLocaleString(el ? 'el' : 'en', { maximumFractionDigits: 3 }) : '—'])}
          ${active.length ? row(t.mLens, x => ['', `${active.filter(id => lensVerdict(id, x) === true).length}/${active.length}`]) : ''}
        </tbody>
      </table></div>
    </div>`;
  if (list.length >= 2) {
    const host = document.createElement('div'); host.className = 'fsi-slot';
    modal.querySelector('.fs98-table-wrap').before(host);
    const pairs = list.flatMap((x, i) => list.slice(i + 1).map(y => [x, y]));
    const show = index => {
      const [x, y] = pairs[index];
      host.replaceChildren();
      loadImpact(host, x.barcode, y.barcode);
    };
    if (pairs.length > 1) {
      const select = document.createElement('select'); select.className = 'fsi-pairs';
      select.setAttribute('aria-label', el ? 'Επιλογή ζεύγους προϊόντων' : 'Choose two products');
      pairs.forEach(([x, y], i) => select.add(new Option(x.name + ' → ' + y.name, String(i))));
      select.addEventListener('change', () => show(select.selectedIndex));
      host.before(select);
    }
    show(0);
  }
  modal.querySelector('[data-fs98-close-cmp]')?.addEventListener('click', closeModal);
  modal.querySelectorAll('[data-fs98-rm]').forEach(b => b.addEventListener('click', () => {
    const next = getCompareList().filter(x => String(x.barcode) !== b.dataset.fs98Rm);
    writeJSON(COMPARE_KEY, next); renderTray();
    if (next.length) openCompareModal(); else closeModal();
    schedule();
  }));
  (modal.querySelector('[data-fs98-close-cmp]'))?.focus();
}

function exportBackup() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && BACKUP_KEY.test(k)) data[k] = localStorage.getItem(k); }
  const blob = new Blob([JSON.stringify({ app: 'FoodScan', version: '108.7.0', exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `foodscan-backup-${todayKey()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function importBackup(text) {
  const pairs = parseBackup(text);
  for (const [k, v] of pairs) localStorage.setItem(k, v);
  return pairs.length;
}

/* Which page, which cards. The home hub needs the language, the saved/history/log data and the lens set: when none of them changed, nothing is redone. */
let lastKey = '', lastWhere = '', lastImpactContext = '';

/* ---- 100: "Swap list" buttons on the product page's healthier-swap rows (prices/swaps-ui-v88.js draws the rows; this adds one button under each) ---------------- */
function toggleSwap(b) {
  const a = b.closest('li')?.querySelector('a.fs88__item'), gk = gtin14(b.dataset.code), page = routeInfo().code;
  if (!a || !gk) return;
  const cur = getList();
  if (cur.some(x => x.gtin === gk)) writeJSON(LIST_KEY, listRemove(cur, gk));
  else {
    const rec = newestDailyRecord(readAllRecords().get(recordKey(page)), snapshotRecord(page));
    writeJSON(LIST_KEY, listAdd(cur, {
      code: b.dataset.code, name: a.querySelector('.fs88__name')?.textContent || '', brand: a.querySelector('.fs88__brand')?.textContent || '', grade: a.querySelector('.fs88__grade b')?.textContent || '',
      forCode: page, forName: rec?.product?.name || '', forGrade: rec ? safeGrade(rec.product) : null
    }, Date.now()));
  }
  ensureSwapButtons(document.getElementById('view'), page);
}
function ensureSwapButtons(view, code) {
  if (!view) return;
  const t = tr(), list = getList();
  for (const a of view.querySelectorAll('a.fs88__item[href*="#/p/"]')) {
    const li = a.closest('li'), to = (a.getAttribute('href').match(/#\/p\/(\d{8,14})/) || [])[1], gk = gtin14(to);
    if (!li || !gk || gk === gtin14(code)) continue;
    const on = list.some(x => x.gtin === gk);
    let b = li.querySelector(':scope > .fs100-add');
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'fs98-btn fs98-btn--sm fs100-add'; li.append(b); b.addEventListener('click', () => toggleSwap(b)); }
    b.dataset.code = to;
    const text = on ? t.listOn : t.listAdd;
    if (b.textContent !== text) b.textContent = text;
    b.setAttribute('aria-pressed', String(on));
  }
}

// Warm only the existing report module, not product data, while the scanner is
// already ready. The normal router reuses the same URL; no new API requests.
let warmScheduled = false;
const REPORT_ENTRY = '/assets/chunk-4U25V521-v111.js';
function scannerReady() {
  const cam = document.getElementById('cam');
  return !!(cam && !cam.paused && cam.readyState >= 2) || document.activeElement?.id === 'digits';
}
function reportWarmAllowed() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return routeInfo().page === 'scan' && canWarmReport({ready:scannerReady(),hidden:document.hidden,saveData:conn?.saveData,effectiveType:conn?.effectiveType});
}
function maybeWarmReport() {
  if (warmScheduled || !reportWarmAllowed() || document.querySelector('link[rel="modulepreload"][href="'+REPORT_ENTRY+'"]')) return;
  warmScheduled = true;
  const run = () => {
    warmScheduled = false;
    if (!reportWarmAllowed() || document.querySelector('link[rel="modulepreload"][href="'+REPORT_ENTRY+'"]')) return;
    const link = document.createElement('link'); link.rel = 'modulepreload'; link.href = REPORT_ENTRY;
    link.setAttribute('fetchpriority','low'); document.head.append(link);
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run);
  else setTimeout(run, 300);
}

// The same lazy component handles suggested swaps, pinned foods and shared links.
// Only product IDs are used for source lookups. The scenario and profile stay local.
async function loadImpact(slot, baseCode, swapCode, placement = 'compare') {
  const panel = document.createElement('section'); panel.className = 'fsi-panel'; slot.append(panel);
  panel.textContent = isEl() ? 'Φόρτωση…' : 'Checking nutrition…';
  const local = c => newestDailyRecord(readAllRecords().get(recordKey(c)), snapshotRecord(c))?.product || null;
  const localPeers = () => [...readAllRecords().values(), ...snapshotIndex(readRaw('fs591:source-snapshots')).values()].map(r => r.product);
  try {
    const m = await import('./swap-impact-ui-v1.mjs');
    if (panel.isConnected) await m.mountImpact(panel, { baseCode, swapCode, local, localPeers, placement, language: isEl() ? 'el' : 'en' });
  } catch {
    if (!panel.isConnected) return;
    panel.textContent = isEl() ? 'Δεν φορτώθηκε. ' : 'Could not load comparison. ';
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'fsi-confirm';
    retry.textContent = isEl() ? 'Δοκίμασε ξανά' : 'Retry';
    retry.addEventListener('click', () => { panel.remove(); loadImpact(slot, baseCode, swapCode, placement); });
    panel.append(retry);
  }
}
function ensureCompareImpact(view, { code, to }) {
  const page = view.querySelector('.vs2');
  const links = page?.querySelectorAll('.vs2__heads a.vs2__head');
  // Wait for this exact pair, not the skeleton or the previous route's DOM.
  if (links?.length !== 2 || ![code, to].every((id, i) => sameFood(id, links[i].hash.split('/')[2]))) return;
  const anchor = page.querySelector('.vs2__line'); if (!anchor) return;
  const key = [code, to, lang(), readSig('fs13:profile')].join(':');
  let slot = page.querySelector('.fsi-direct');
  if (slot?.dataset.key === key) return;
  slot?.remove();
  slot = document.createElement('div'); slot.className = 'fsi-slot fsi-direct'; slot.dataset.key = key;
  anchor.after(slot); loadImpact(slot, code, to);
}

/* One optional, profile-guarded chart directly after the unchanged product
 * report. Use the already vetted first in-aisle result, not a second ranking
 * path. Only check the selected pair once the visitor approaches the section. */
let impactWatch = null;
function ensureProductImpact(view, code) {
  const report = view.querySelector('.report:not([aria-busy="true"])');
  const main = report?.querySelector('.report__main');
  const hero = main?.querySelector('.hero:not(.hero--skel)');
  const shown = hero?.querySelector('.hero__name > p')?.textContent?.split(' · ').at(-1)?.trim();
  if (!shown || !sameFood(shown, code)) return;
  const alt = main.querySelector('#alt');
  const first = alt?.querySelector('.card--swap a.swap__link[href^="#/p/"], .card--swap .nutrition-option a[href^="#/p/"]');
  const possible = first?.hash.split('/')[2]?.split('?')[0];
  const candidate = possible && validBarcode(possible) && !sameFood(possible, code) ? possible : '';
  const waiting = !candidate && (!alt?.children.length || !!alt.querySelector('[aria-busy="true"]'));
  const key = [code, candidate, waiting, lang(), readSig('fs13:profile')].join(':');
  let slot = main.querySelector(':scope > .fsi-product-switch');
  if (slot?.dataset.key === key) return;
  impactWatch?.disconnect(); impactWatch = null;
  if (!slot) {
    slot = document.createElement('section'); slot.className = 'fsi-slot fsi-product-switch';
    hero.after(slot);
  } else slot.replaceChildren();
  slot.dataset.key = key; delete slot.dataset.started;

  const shell = document.createElement('div'); shell.className = 'fsi-product-placeholder';
  const heading = document.createElement('h2'); heading.textContent = isEl() ? 'Τι αλλάζει αν το αντικαταστήσεις;' : 'What changes if you switch?';
  const note = document.createElement('p');
  note.textContent = candidate
    ? (isEl() ? 'Σύγκρινε ίσες ποσότητες με βάση τις διατροφικές ετικέτες.' : 'Compare equal portions using both nutrition labels.')
    : (isEl() ? 'Δεν εμφανίζεται ακόμη επιβεβαιωμένο παρόμοιο προϊόν.' : 'No verified similar option is shown yet.');
  shell.append(heading,note); slot.append(shell);
  const manual = report.querySelector('[data-act="r:aisle-compare"]');
  if (!candidate && manual) {
    const button = document.createElement('button'); button.className = 'fsi-manual'; button.type = 'button';
    button.textContent = isEl() ? 'Σύγκρινε άλλο τρόφιμο' : 'Compare another food';
    button.addEventListener('click', () => manual.click()); shell.append(button);
  }
  if (!candidate) return;
  const load = () => {
    if (!slot.isConnected || routeInfo().code !== code || slot.dataset.key !== key || slot.dataset.started) return;
    slot.dataset.started = '1';
    shell.remove(); loadImpact(slot, code, candidate, 'product');
  };
  if (typeof IntersectionObserver !== 'undefined') {
    impactWatch = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      impactWatch?.disconnect(); impactWatch = null; load();
    }, {rootMargin:'140px 0px'});
    impactWatch.observe(slot);
  } else load();
}

function refreshImpactContext(view) {
  const labels = labelKeys();
  const impactContext = [lang(), readSig('fs13:profile'), ...[...labels.values()].map(k => k + ':' + readSig(k))].join('|');
  if (lastImpactContext !== impactContext) {
    lastImpactContext = impactContext; closeModal(); impactWatch?.disconnect(); impactWatch = null;
    view.querySelectorAll('.fsi-slot').forEach(slot => slot.remove());
  }
  return labels;
}

function sync() {
  const view = document.getElementById('view');
  if (!view) return;
  const r = routeInfo(), where = `${r.page}:${r.code}:${r.to || ''}`;
  if (where !== lastWhere) { lastWhere = where; impactWatch?.disconnect(); impactWatch = null; picker = null; trustRetry = 0; closeModal(); }   // the amounts row and the compare dialog belong to one page: leaving it closes them
  if (r.page === 'scan') {
    enhanceStudioScanner(view);
    // Do not parse history, enumerate label storage, check prices or render
    // overlays while the camera is decoding frames. Pinned products stay saved.
    lastKey = where;
    const tray = document.getElementById('fs98-tray'); if (tray) tray.hidden = true;
    view.querySelectorAll('.fs98-hub, .fs98-trust').forEach(n => n.remove());
    maybeWarmReport();
    return;
  }
  if (r.page === 'home') {
    // The lazy home renderer owns the first paint. Enhance it only once ready.
    if (!view.querySelector(':scope > .view > .page.home')) return;
    mountStudioHome(view);
  }
  const currentLabels = refreshImpactContext(view);
  if (r.page === 'compare') ensureCompareImpact(view, r);
  if (r.page === 'product') { ensureSwapButtons(view, r.code); ensureProductImpact(view, r.code); }
  // Exact storage revision tokens: skip repaint when no input has changed.
  const qk = r.page === 'product' ? globalThis.__fs85quick?.get(r.code) : null;
  const mk = marketNow(), key = [r.page, r.code, lang(), `${mk.code}:${mk.source}:${mk.suggest || ''}`, readSig(PORTION_KEY), recordsKey(currentLabels), readSig('fs591:source-snapshots'), readSig('fs13:profile'), priorityDepsVersion, readSig(DAILY_KEY), readSig(LENS_KEY), readSig(COMPARE_KEY), readSig(LIST_KEY), readSig(TRACK_KEY), priceVersion, qk ? `${qk.kind}:${qk.state}` : '', todayKey()].join('\u0001');
  const present = r.page === 'home' ? !!view.querySelector('.fs98-hub') : r.page === 'product' ? !!view.querySelector('.fs98-trust') : true;
  if (key === lastKey && present) return;
  lastKey = key;
  if (r.page === 'home') { view.querySelectorAll('.fs98-trust').forEach(n => n.remove()); renderHub(view); }
  else if (r.page === 'product' && r.code) { view.querySelectorAll('.fs98-hub').forEach(n => n.remove()); renderProductTrust(view, r.code); ensureProductImpact(view, r.code); }
  else view.querySelectorAll('.fs98-hub, .fs98-trust').forEach(n => n.remove());
  renderTray();
}

let timer = 0;
function schedule() { if (!timer) timer = setTimeout(() => { timer = 0; sync(); }, 90); }
const ours = n => { const e = n?.nodeType === 1 ? n : n?.parentElement; return !!e?.closest?.('.fs98-hub, .fs98-trust, .fs98-tray, .fs98-modal, .fs100-add, .fsi-slot, .fsi-panel, .fsi-open'); };
function start() {
  const host = document.getElementById('app');
  const enhanceReadyRoute = () => {
    const view = document.getElementById('view'), page = routeInfo().page;
    if (!view) return;
    if (page === 'home') mountStudioHome(view);
    if (document.body.dataset.route === 'search') mountStudioSearch(view);
    if (page === 'scan') enhanceStudioScanner(view);
  };
  if (host) new MutationObserver(muts => {
    // At native route paint, arrange the ready controls before the next
    // frame rather than displaying two consecutive home arrangements.
    if (muts.some(m => m.target === host || m.target.id === 'view' || m.target.matches?.('#view > .view'))) enhanceReadyRoute();
    if (muts.some(m => !ours(m.target))) schedule();
  }).observe(host, { childList: true, subtree: true });
  enhanceReadyRoute();
  addEventListener('hashchange', schedule); addEventListener('popstate', schedule); addEventListener('storage', schedule); addEventListener('fs:language', schedule);
  document.addEventListener('playing', e => { if(e.target?.id === 'cam') maybeWarmReport(); }, true);
  document.addEventListener('focusin', e => { if(e.target?.id === 'digits') maybeWarmReport(); });
  document.addEventListener('visibilitychange', () => { if(!document.hidden) maybeWarmReport(); });
  addEventListener('foodscan:market', () => { priceBook.clear(); priceVersion++; schedule(); });   // 102: the country was changed on another page (Prices, a product card): the hub follows
  schedule();
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
