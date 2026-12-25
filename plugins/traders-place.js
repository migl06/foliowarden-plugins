// Traders Place: positions, transactions and mailbox documents from the customer portal. Reads only.
// On the phone the user logs in inside the browser window; on the PC the portal stays invisible and the app asks for the login.

const LOGIN = 'https://portal.tradersplace.de/de/login?user=b2ctp';
const HOME = 'https://portal.tradersplace.de/group/guest/home';
const SAY = {
  open: { de: 'Öffne Traders Place …', en: 'Opening Traders Place …', fr: 'Ouverture de Traders Place …', es: 'Abriendo Traders Place …' },
  window: { de: 'Bitte anmelden (Handynummer, PIN, SMS-TAN)', en: 'Please log in (mobile number, PIN, SMS code)', fr: 'Connectez-vous (numéro de mobile, PIN, code SMS)', es: 'Inicie sesión (móvil, PIN, código SMS)' },
  login: { de: 'Bei Traders Place anmelden', en: 'Log in to Traders Place', fr: 'Connexion à Traders Place', es: 'Iniciar sesión en Traders Place' },
  phone: { de: 'Mobilfunknummer', en: 'Mobile number', fr: 'Numéro de mobile', es: 'Número de móvil' },
  pin: { de: 'PIN', en: 'PIN', fr: 'PIN', es: 'PIN' },
  since: { de: 'Dokumente laden ab', en: 'Load documents from', fr: 'Charger les documents depuis', es: 'Cargar documentos desde' },
  memory: { de: 'Nummer und PIN werden nur für diesen Abruf gebraucht und nicht gespeichert.', en: 'Number and PIN are only used for this fetch and not stored.', fr: 'Le numéro et le PIN ne servent que pour cette récupération et ne sont pas enregistrés.', es: 'El número y el PIN solo se usan para esta descarga y no se guardan.' },
  request: { de: 'Fordere SMS-TAN an …', en: 'Requesting SMS code …', fr: 'Demande du code SMS …', es: 'Solicitando código SMS …' },
  tan: { de: 'SMS-TAN eingeben', en: 'Enter the SMS code', fr: 'Saisir le code SMS', es: 'Introducir el código SMS' },
  tanNote: { de: 'Traders Place hat sie gerade an dein Handy geschickt.', en: 'Traders Place has just sent it to your phone.', fr: 'Traders Place vient de l’envoyer sur votre téléphone.', es: 'Traders Place acaba de enviarlo a su móvil.' },
  check: { de: 'Anmeldung wird geprüft …', en: 'Checking the login …', fr: 'Vérification de la connexion …', es: 'Comprobando el inicio de sesión …' },
  noField: { de: 'Traders Place hat kein Feld für die SMS-TAN gezeigt. Bitte später noch einmal versuchen.', en: 'Traders Place did not show a field for the SMS code. Please try again later.', fr: 'Traders Place n’a pas affiché de champ pour le code SMS. Réessayez plus tard.', es: 'Traders Place no ha mostrado el campo para el código SMS. Inténtelo más tarde.' },
  refused: { de: 'Traders Place hat die Anmeldung abgelehnt: ', en: 'Traders Place refused the login: ', fr: 'Traders Place a refusé la connexion : ', es: 'Traders Place ha rechazado el acceso: ' },
  incomplete: { de: 'Traders Place zeigt das Depot nicht an. Deine gespeicherten Daten sind unverändert.', en: 'Traders Place does not show the depot. Your stored data is unchanged.', fr: 'Traders Place n’affiche pas le portefeuille. Vos données enregistrées sont inchangées.', es: 'Traders Place no muestra la cartera. Sus datos guardados no han cambiado.' },
  documents: { de: 'Lade Dokumente aus der Postbox …', en: 'Loading documents from the mailbox …', fr: 'Chargement des documents …', es: 'Cargando documentos …' },
};
const depotText = (i, n, name) => ({ de: `Lese Depot ${i} von ${n}: ${name}`, en: `Reading depot ${i} of ${n}: ${name}`, fr: `Lecture du portefeuille ${i} sur ${n} : ${name}`, es: `Leyendo cartera ${i} de ${n}: ${name}` });

/* ------------------------------------------------------------ reading texts */

function number(s) {
  let c = String(s || '').replace(/[^0-9,.-]/g, '');
  if (c.includes(',')) c = c.replace(/\./g, '').replace(',', '.');
  const v = parseFloat(c);
  return Number.isFinite(v) ? v : 0;
}

function cleanName(raw) {
  let c = String(raw || '').trim();
  for (const end of ['DL-', 'DL -', 'DL 0', 'O.N.', 'NA O.N.', 'INH.', 'REG.SHARES', 'REG. SHARES', 'CLASS A', 'CL. A', 'CL. B']) {
    const at = c.toUpperCase().indexOf(end);
    if (at > 2) c = c.slice(0, at).trim();
  }
  return c.replace(/\s+/g, ' ');
}

/** Rows of the table "Depotumsätze" (texts of the cells). */
function transactionsOf(rows) {
  const amounts = (cell) => (cell.match(/-?[\d.]+,\d+/g) || []).map(number);
  return rows.flatMap((cells) => {
    if (cells.length < 6) return [];
    const date = cells[0].match(/(\d{2}\.\d{2}\.\d{4})/), name = cells[1].match(/^(.*?)\s*([A-Z]{2}[A-Z0-9]{9}\d)$/);
    const shares = cells[2].match(/([\d.,]+)\s*Stk\.?\s*([\d.,]+)/), type = cells[5].match(/(Kauf|Verkauf)\s*([\d.]*)/);
    if (!(date && name && shares && type)) return [];
    const [taxes, fees] = [...amounts(cells[3]), 0, 0], [, total] = [...amounts(cells[4]), 0, 0];
    return [{ isin: name[2], name: cleanName(name[1]), type: type[1] === 'Kauf' ? 'BUY' : 'SELL', shares: number(shares[1]), price: number(shares[2]),
      total_amount: Math.abs(total), fees, taxes, date: date[1], order_no: type[2].replace(/\./g, '') || null, source: 'Depotumsätze' }];
  });
}

/** Rows of the depot widget. The portal shows no ISIN there; the app finds it by the name of the bookings. */
function positionsOf(rows) {
  return rows.map((r) => {
    const shares = number(r.shares), value = number(r.value), gain = number(r.gain);
    const price = shares > 0 && value > 0 ? value / shares : 0;
    return { name: cleanName(r.name), shares, price: Math.round(price * 100) / 100, buy_price: Math.round((price / (1 + gain / 100)) * 100) / 100 };
  }).filter((p) => p.shares > 0 && p.name);
}

/* ------------------------------------------------------------ inside the page of the portal */

const look = () => ({
  ready: document.readyState === 'complete', old: window.fwOld === 1, url: location.pathname,
  login: !!document.querySelector('#c_loginPhoneNo'),
  home: !!document.querySelector('[id*="SEC_ACCOUNT_BALANCE"], #secAccountId'),
  inside: !!document.querySelector("#secAccountId, a[href*='goToPostbox'], a[href*='target=POSTBOX']"),
  table: !!document.querySelector('#c_depotumsaetzeTable'),
  notice: !!document.querySelector('#readNotificationBtn')?.offsetParent,
  depots: Array.from(document.querySelectorAll('#secAccountId option')).map((o) => ({ value: o.value, text: o.text.trim(), selected: o.selected })),
  error: Array.from(document.querySelectorAll('.c_error, .c_msgError, .alert, .c_formError, .portlet-msg-error')).filter((e) => e.offsetParent).map((e) => e.innerText.trim()).find(Boolean) || '',
});
const readPositions = () => {
  const widget = document.querySelector('[id*="SEC_ACCOUNT_BALANCE"]');
  return Array.from(widget?.querySelectorAll('[class*="c_widgetDataRow"]') || []).filter((r) => r.innerText.includes('Stk')).map((r) => {
    const part = (k) => (r.querySelector(`[id*="${k}"]`)?.innerText || '').trim();
    return { name: part('selectItemFactSheetActionURL') || r.querySelector('a')?.innerText.trim() || '', shares: part('formattedNumbers'), value: part('formattedClosedTradeAmount'), gain: part('formattedRelativeProfit') };
  });
};
const readTable = () => Array.from(document.querySelectorAll('#c_depotumsaetzeTable tr'))
  .map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.innerText.replace(/\s+/g, ' ').trim())).filter((c) => c.length >= 6);
// each of these leaves the page; fwOld tells the old page from the new one
const chooseDepot = (value) => {
  const s = document.querySelector('#secAccountId');
  window.fwOld = 1;
  s.value = value;
  if (window.jQuery) window.jQuery(s).trigger('change');
  s.dispatchEvent(new Event('change', { bubbles: true }));
};
const toTable = () => {
  const b = document.querySelector('#secAccountTransactionWidget_goToSecAccountTransactionButton, #footerMenuItem_SEC_ACCOUNT_TRANSACTION');
  if (!b) return false;
  window.fwOld = 1;
  b.click();
  return true;
};
/** Chooses the longest period the page offers. */
const wholePeriod = () => {
  const s = document.querySelector("#c_accountTimeFrame, #c_timeSlot, select[name*='time' i], select[name*='slot' i], select[name*='zeit' i], select[name*='period' i]");
  const months = (o) => {
    const text = o.text.toLowerCase(), n = parseInt(text.match(/\d+/) || 0, 10);
    return /alle|gesamt|max/.test(text) ? Infinity : /jahr/.test(text) ? n * 12 : /monat/.test(text) ? n : 0;
  };
  const best = Array.from(s?.options || []).reduce((a, o) => (months(o) > (a ? months(a) : 0) ? o : a), null);
  if (!best || s.value === best.value) return false;
  s.value = best.value;
  if (window.jQuery) window.jQuery(s).trigger('change');
  s.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#secAccountTransactionFormFilterSubmit')?.click();
  return true;
};
const nextPage = () => {
  const found = [...document.querySelectorAll('.c_paginationNext:not(.disabled), .pagination .next:not(.disabled), a[title*="Nächste"]'),
    ...Array.from(document.querySelectorAll('a, button')).filter((e) => e.innerText.trim() === 'Weiter' && !e.disabled)].find((e) => e.offsetParent);
  if (!found) return false;
  (found.querySelector('a, button') || found).click();
  return true;
};
const leave = () => { window.fwOld = 1; };

/* ------------------------------------------------------------ the fetch */

async function until(fw, good, seconds, every = 700) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await fw.sleep(every)) {
    const s = await fw.page.run(look).catch((e) => { if (fw.platform === 'phone') throw e; return null; });   // on the PC the page may just be changing
    if (s?.notice) { await fw.page.click('#readNotificationBtn').catch(() => {}); continue; }
    if (s?.ready && good(s)) return s;
  }
  return null;
}

/** Waits until the page shows something other than `before`, whether it was loaded again or only its table. */
async function changed(fw, before, seconds = 10) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    await fw.sleep(500);
    const now = await fw.page.run(readTable).catch(() => null);
    if (now && (await fw.page.run(look).catch(() => null))?.ready && JSON.stringify(now) !== before) return true;
  }
  return false;
}

function mobile(raw) {
  const n = String(raw).replace(/[\s\-/]/g, '');
  const m = n.match(/^(?:\+|00)(49|43|41)(.*)$/);
  return m ? { country: `00${m[1]}`, number: m[2] } : { country: '0049', number: n.replace(/^\+/, '') };
}

const FRESH = ':visible:not(#c_loginPhoneNo):not(#c_loginPin):not([data-fw-seen])';
const TAN = ['#c_loginTan:visible', ...["[id*='tan' i]", "[name*='tan' i]", "[placeholder*='tan' i]", "[autocomplete='one-time-code']"].map((s) => `input${s}${FRESH}`)].join(', ');
const SEND = [":has-text('Anmelden')", ":has-text('Weiter')", ":has-text('Login')", ":has-text('Bestätigen')", "[type='submit']"].map((s) => `button${s}:visible`).join(', ');

async function hiddenLogin(fw, who) {
  await fw.page.open(LOGIN);
  if (!(await until(fw, (s) => s.login, 15))) throw new Error(fw.text(SAY.incomplete));
  const { country, number: local } = mobile(who.phone);
  await fw.page.run((code) => {
    const s = document.querySelector("select[name='countrycode'], #countrycode");
    if (s) { s.value = code; s.dispatchEvent(new Event('change', { bubbles: true })); }
  }, country);
  await fw.page.fill('#c_loginPhoneNo', local);
  await fw.page.fill('#c_loginPin', who.pin.trim());
  await fw.page.run(() => { document.querySelectorAll('input').forEach((i) => { if (i.offsetParent) i.setAttribute('data-fw-seen', ''); }); });
  await fw.status(SAY.request, 25);
  await fw.page.click("button:has-text('SMS-TAN anfordern')");
  let there = false;
  for (let i = 0; i < 15 && !there; i++) {
    await fw.sleep(1000);
    const s = await fw.page.run(look).catch(() => null);
    if (s?.error) throw new Error(fw.text(SAY.refused) + s.error);
    there = (await fw.page.find(TAN).catch(() => ({}))).count > 0;
  }
  if (!there) throw new Error(fw.text(SAY.noField));
  const { tan } = await fw.ask({ title: SAY.tan, note: SAY.tanNote, fields: [{ name: 'tan', type: 'code', label: { de: 'SMS-TAN', en: 'SMS code', fr: 'Code SMS', es: 'Código SMS' } }] });
  await fw.status(SAY.check, 40);
  await fw.page.fill(TAN, tan.trim());
  await fw.page.click(SEND);
  for (let i = 0; i < 25; i++) {
    await fw.sleep(1000);
    const s = await fw.page.run(look).catch(() => null);
    if (s?.notice) await fw.page.click('#readNotificationBtn').catch(() => {});
    else if (s?.inside && !s.url.includes('/login')) return;
    else if (s?.error) throw new Error(fw.text(SAY.refused) + s.error);
  }
  throw new Error(fw.text(SAY.incomplete));
}

async function goHome(fw) {
  await fw.page.run(leave);
  await fw.page.load(HOME);
  const s = await until(fw, (x) => !x.old && x.home, 30);
  if (!s) throw new Error(fw.text(SAY.incomplete));
  return s;
}

async function mailbox(fw, since) {
  await fw.status(SAY.documents, 82);
  const link = "a[href*='goToPostbox'], a[href*='target=POSTBOX'], a:has-text('Postbox')";
  if (!(await fw.page.find(link)).count) await goHome(fw);
  await fw.page.click(link);
  await fw.sleep(4000);
  const done = new Set();
  for (const folder of ['Posteingang', 'Archiv']) {
    await fw.page.run((name, from) => {
      const s = document.querySelector('#filterPostboxFolder'), o = Array.from(s?.options || []).find((x) => x.text.trim() === name), d = document.querySelector('#c_timeFrameDateStart');
      if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); }
      if (d) { d.value = from; d.dispatchEvent(new Event('change', { bubbles: true })); }
      document.querySelector('#eBoxFormFilterSubmit')?.click();
    }, folder, since);
    await fw.sleep(4000);
    for (let page = 0; page < 30; page++) {
      const rows = (await fw.page.run(() => Array.from(document.querySelectorAll('button[id^="DETAILS_"]')).map((b) => ({ id: b.id.slice(8), url: b.dataset.url,
        cells: Array.from(b.closest('tr')?.querySelectorAll('td') || []).map((c) => c.innerText.trim()) })))).filter((r) => r.url && !done.has(r.id));
      for (const r of rows) {
        done.add(r.id);
        const [type = '', subject = ''] = r.cells, day = subject.match(/per (\d{2})\.(\d{2})\.(\d{4})/);
        const name = `${day ? `${day[3]}-${day[2]}-${day[1]}` : '0000-00-00'}_${r.id}_${`${type}_${subject}`.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 90).replace(/^_+|_+$/g, '')}`;
        const answer = await fw.page.document(r.url, name).catch(() => null);
        if (answer?.state !== 'other') continue;
        // the message shows a page around the PDF: follow its links, but never one that files or deletes the message
        const links = [...answer.text.matchAll(/\b(?:href|src|data)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, '&'))
          .filter((u) => !/^(javascript:|#|mailto:|data:)/i.test(u) && !/action=(archive|delete)/i.test(u) && !/\.(css|js|png|svg|ico|gif|jpe?g|woff2?)(\?|$)/i.test(u));
        for (const u of links) if ((await fw.page.document(u, name).catch(() => null))?.state === 'saved') break;
      }
      if (!rows.length || !(await fw.page.run(nextPage))) break;
      await fw.sleep(3000);
    }
  }
}

definePlugin({
  async fetch(fw) {
    await fw.status(SAY.open, 10);
    let since = '01.01.2020';
    if (fw.platform === 'pc') {
      const who = await fw.ask({ title: SAY.login, note: SAY.memory, fields: [
        { name: 'phone', type: 'tel', label: SAY.phone, hint: '0170 1234567' }, { name: 'pin', type: 'password', label: SAY.pin },
        { name: 'since', type: 'date', label: SAY.since, value: '2020-01-01', remember: true }] });
      since = who.since.split('-').reverse().join('.');
      await hiddenLogin(fw, who);
    } else {
      await fw.page.open(LOGIN, { title: SAY.window });
      await fw.status(SAY.window, 20);
    }
    let s = await until(fw, (x) => x.home || (x.inside && !x.login) || x.table, fw.platform === 'phone' ? 360 : 30, 1000);
    if (!s) throw new Error(fw.text(SAY.incomplete));
    if (!s.home) s = await goHome(fw);

    const depots = s.depots.length ? s.depots : [{ value: '', text: 'Depot', selected: true }];
    const positions = [], rows = [];
    for (const [i, d] of depots.entries()) {
      await fw.status(depotText(i + 1, depots.length, d.text), 50 + Math.round((30 * i) / depots.length));
      if (i > 0) await goHome(fw);
      if (i > 0 || (depots.length > 1 && !d.selected)) {
        await fw.page.run(chooseDepot, d.value);
        // never read the depot before it twice, and never store half of what is there
        if (!(await until(fw, (x) => !x.old && x.home && x.depots.some((o) => o.selected && o.value === d.value), 30))) throw new Error(fw.text(SAY.incomplete));
      }
      positions.push(...positionsOf(await fw.page.run(readPositions)));
      if (!(await fw.page.run(toTable)) || !(await until(fw, (x) => !x.old && x.table, 30))) continue;
      let shown = await fw.page.run(readTable);
      if ((await fw.page.run(wholePeriod)) && (await changed(fw, JSON.stringify(shown)))) shown = await fw.page.run(readTable);
      for (let page = 0; page < 15; page++) {
        rows.push(...shown);
        if (!(await fw.page.run(nextPage)) || !(await changed(fw, JSON.stringify(shown)))) break;
        shown = await fw.page.run(readTable);
      }
    }
    if (fw.platform === 'pc') await mailbox(fw, since).catch(() => {});     // documents are an extra, the depot counts without them
    return { positions, transactions: transactionsOf(rows) };
  },
});
if (typeof module !== 'undefined') module.exports = { number, cleanName, transactionsOf, positionsOf, mobile };
