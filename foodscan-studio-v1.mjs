/* FoodScan’s home workbench. Move the native controls, never clone a form,
 * invent a product, or create another router. The interactive example is kept. */
const COPY = {
  en: {
    folio: 'GROCERY LABELS, DECODED', first: 'Read the label.', last: 'Know your food.',
    lead: 'Scan a barcode to check the grade, what drives it, and how a similar food compares.',
    lookup: 'Name or barcode', example: 'Try a sample scan',
    demo: 'See how a label turns into a grade and a side-by-side comparison. No camera needed.',
    fallbackTitle: 'Try it with a real product', fallbackLead: 'Open the scanner for a food you have, or choose one of the examples above.',
    series: 'SCAN / READ / COMPARE', workspace: 'Choice workspace',
  },
  el: {
    folio: 'ΔΙΑΒΑΣΕ ΤΗΝ ΕΤΙΚΕΤΑ', first: 'Διάβασε την ετικέτα.', last: 'Μάθε τι τρως.',
    lead: 'Σκάναρε τον γραμμωτό κώδικα για να δεις τη βαθμολογία, πώς προκύπτει και πώς συγκρίνεται με ένα παρόμοιο τρόφιμο.',
    lookup: 'Όνομα ή κωδικός', example: 'Δοκίμασε μια σάρωση',
    demo: 'Δες πώς μια ετικέτα γίνεται βαθμολογία και σύγκριση. Δεν χρειάζεται κάμερα.',
    fallbackTitle: 'Δοκίμασε με ένα προϊόν', fallbackLead: 'Άνοιξε τη σάρωση για ένα τρόφιμο που έχεις ή διάλεξε ένα παράδειγμα παραπάνω.',
    series: 'ΣΑΡΩΣΗ / ΕΤΙΚΕΤΑ / ΣΥΓΚΡΙΣΗ', workspace: 'Χώρος επιλογών',
  },
  de: {
    folio: 'LEBENSMITTEL IM KLARTEXT', first: 'Lies das Etikett.', last: 'Wisse, was du isst.',
    lead: 'Scanne den Barcode. Sieh die Bewertung, ihre Gründe und den Vergleich mit einem ähnlichen Produkt.',
    lookup: 'Name oder Barcode', example: 'Probiere einen Scan aus',
    demo: 'So wird aus einem Etikett eine Bewertung und ein Vergleich. Ganz ohne Kamera.',
    fallbackTitle: 'Mit einem Produkt ausprobieren', fallbackLead: 'Öffne den Scanner für dein Produkt oder wähle eines der Beispiele oben.',
    series: 'SCANNEN / LESEN / VERGLEICHEN', workspace: 'Produktauswahl',
  },
  es: {
    folio: 'ETIQUETAS SIN MISTERIO', first: 'Lee la etiqueta.', last: 'Conoce lo que comes.',
    lead: 'Escanea un código de barras para ver la nota, sus motivos y cómo se compara con otro alimento similar.',
    lookup: 'Nombre o código', example: 'Prueba un escaneo',
    demo: 'Mira cómo una etiqueta se convierte en una nota y una comparación. Sin usar la cámara.',
    fallbackTitle: 'Pruébalo con un producto', fallbackLead: 'Abre el escáner para tu producto o elige uno de los ejemplos de arriba.',
    series: 'ESCANEA / LEE / COMPARA', workspace: 'Espacio de elección',
  },
  fr: {
    folio: 'LES ÉTIQUETTES DÉCRYPTÉES', first: 'Lisez l’étiquette.', last: 'Sachez ce que vous mangez.',
    lead: 'Scannez un code-barres pour voir la note, ses raisons et la comparaison avec un produit similaire.',
    lookup: 'Nom ou code-barres', example: 'Essayez un scan',
    demo: 'Voyez comment une étiquette devient une note et un comparatif. Sans caméra.',
    fallbackTitle: 'Essayez avec un vrai produit', fallbackLead: 'Ouvrez le scanner pour votre produit ou choisissez l’un des exemples ci-dessus.',
    series: 'SCANNER / LIRE / COMPARER', workspace: 'Espace de choix',
  },
  it: {
    folio: 'ETICHETTE IN CHIARO', first: 'Leggi l’etichetta.', last: 'Scopri cosa mangi.',
    lead: 'Scansiona il codice a barre per vedere il voto, i motivi e il confronto con un alimento simile.',
    lookup: 'Nome o codice a barre', example: 'Prova una scansione',
    demo: 'Scopri come un’etichetta diventa un voto e un confronto. Non serve la fotocamera.',
    fallbackTitle: 'Prova con un prodotto reale', fallbackLead: 'Apri lo scanner per il tuo prodotto o scegli uno degli esempi qui sopra.',
    series: 'SCANSIONA / LEGGI / CONFRONTA', workspace: 'Spazio di scelta',
  },
};

function node(tag, name, text) {
  const x = document.createElement(tag);
  if (name) x.className = name;
  if (text) x.textContent = text;
  return x;
}

export function mountStudioHome(view) {
  const routeView = view.querySelector(':scope > .view');
  if (!routeView) return null;
  const current = routeView.querySelector(':scope > .fs-studio');
  if (current) return current;

  const page = routeView.querySelector(':scope > .page.home');
  const example = page?.querySelector('.home__hero.hero21');
  const copy = example?.querySelector('.hero21__copy');
  const title = copy?.querySelector('h1'), lead = copy?.querySelector('.lead');
  const scanbox = copy?.querySelector('.scanbox'), scan = scanbox?.querySelector('[data-act="go-scan"]');
  const field = scanbox?.querySelector('#q'), samples = copy?.querySelector('.tryrow');
  const workspace = copy?.querySelector('.pill21'), trust = page?.querySelector('.trustrow');
  if (!(title && lead && scan && field && samples && workspace && trust)) return null;

  const language = document.documentElement.lang.toLowerCase().split('-')[0];
  const t = Object.hasOwn(COPY, language) ? COPY[language] : COPY.en;
  const studio = node('section', 'fs-studio');
  const entry = node('div', 'fs-studio__entry');
  const name = node('p', 'fs-studio__eyebrow', t.folio);
  const titleId = 'fs-studio-title';
  studio.setAttribute('aria-labelledby', titleId);
  title.id = titleId;
  title.replaceChildren(document.createTextNode(t.first + ' '), node('em', '', t.last));
  lead.textContent = t.lead;
  field.placeholder = t.lookup; // the existing translated accessible form label stays.
  field.form?.setAttribute('role', 'search');
  const scanIcon = scan.querySelector('svg');
  const scanName = node('span', 'fs-studio__scan-name', scan.textContent.trim());
  const arrow = node('span', 'fs-studio__arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  scan.replaceChildren(...(scanIcon ? [scanIcon] : []), scanName, arrow);
  entry.append(name, title, lead, scanbox);

  const poster = node('div', 'fs-studio__poster');
  poster.setAttribute('aria-hidden', 'true');
  const detail = node('p', 'fs-studio__folio', 'FOODSCAN / 01');
  const art = node('img', 'fs-studio__art');
  art.srcset = '/assets/editorial-groceries-small-v1.webp 520w, /assets/editorial-groceries-wide-v1.webp 960w';
  art.sizes = '(max-height: 520px) and (min-width: 500px) and (max-width: 899px) 30vw, (min-width: 1200px) 590px, (min-width: 700px) 46vw, calc(100vw - 42px)';
  art.src = '/assets/editorial-groceries-wide-v1.webp';
  art.alt = '';
  art.width = 960;
  art.height = 720;
  art.fetchPriority = 'high';
  art.decoding = 'async';
  art.addEventListener('error', () => {
    art.removeAttribute('srcset');
    art.src = '/assets/studio-shelf-v1.svg';
  }, { once: true });
  poster.append(detail, art, node('p', 'fs-studio__series', t.series));

  workspace.className = 'fs-studio__workspace';
  const workspaceGlyph = workspace.querySelector('svg');
  workspace.replaceChildren(node('span', '', t.workspace), ...(workspaceGlyph ? [workspaceGlyph] : []));
  const tools = node('div', 'fs-studio__tools');
  tools.append(samples, workspace);
  studio.append(entry, poster, tools, trust);

  // The original demo still owns its animation, controls, stage and scale.
  example.classList.add('fs-studio-example');
  const standalone = !!example.querySelector('.stg-phone--standalone, .stg-rail--static');
  const demo = node('h2', '', standalone ? t.fallbackTitle : t.example);
  demo.id = 'fs-studio-example-title';
  example.setAttribute('aria-labelledby', demo.id);
  example.removeAttribute('aria-label');
  copy.append(demo, node('p', 'fs-studio-example__lead', standalone ? t.fallbackLead : t.demo));
  routeView.prepend(studio);
  return studio;
}

export function enhanceStudioScanner(view) {
  const digits = view.querySelector('.scan #digits');
  if (digits && digits.placeholder !== '3017624010701') digits.placeholder = '3017624010701';
  const photo = view.querySelector('.scan #photo[hidden]');
  // Visually hidden, but keyboard reachable. Native file input/change handler unchanged.
  if (photo) {
    photo.classList.add('sr');
    photo.hidden = false;
  }
}

const SEARCH_COPY = {
  en: ['PRODUCT LOOKUP','Type a food name, or use the digits on the pack for an exact match.','Name or barcode','Scan instead'],
  el: ['ΑΝΑΖΗΤΗΣΗ ΠΡΟΪΟΝΤΟΣ','Γράψε το όνομα του τροφίμου ή τον γραμμωτό κώδικα για ακριβές αποτέλεσμα.','Όνομα ή κωδικός','Σάρωση κωδικού'],
  de: ['PRODUKTSUCHE','Gib einen Namen oder für eine genaue Suche den Barcode der Packung ein.','Name oder Barcode','Barcode scannen'],
  es: ['BUSCAR PRODUCTOS','Escribe el nombre o usa el código de barras para encontrar el producto exacto.','Nombre o código','Escanear código'],
  fr: ['RECHERCHE PRODUIT','Saisissez un nom ou le code-barres pour retrouver le produit exact.','Nom ou code-barres','Scanner un code'],
  it: ['RICERCA PRODOTTI','Digita il nome o il codice a barre per trovare il prodotto esatto.','Nome o codice a barre','Scansiona il codice'],
};

/** Search is the only utility that needs new structure. The existing query,
 * results, live region, validation, and navigation handlers stay together in
 * their original native route root. Nothing inspects a private search value. */
export function mountStudioSearch(view) {
  const page = view.querySelector(':scope > .view > .page:has(>#results)');
  const heading = page?.querySelector(':scope > .page__title');
  const form = page?.querySelector(':scope > #finder');
  const status = page?.querySelector(':scope > #finder-msg');
  const field = form?.querySelector('#q');
  if (!(heading && form && field && status)) return;

  const language = document.documentElement.lang.toLowerCase().split('-')[0];
  const [eyebrow, help, placeholder, scanLabel] = Object.hasOwn(SEARCH_COPY, language) ? SEARCH_COPY[language] : SEARCH_COPY.en;
  const header = node('header','fs-lookup');
  const intro = node('div','fs-lookup__intro');
  const action = node('div','fs-lookup__action');
  const scan = node('a','fs-lookup__scan',scanLabel);
  scan.href = '#/scan';
  field.placeholder = placeholder;
  intro.append(node('p','fs-lookup__index',eyebrow),heading,node('p','fs-lookup__help',help));
  page.prepend(header);
  action.append(form,status,scan);
  header.append(intro,action);
}
