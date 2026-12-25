// ING (Germany): the positions of the Direkt-Depot. Reads only.
// On the PC through FinTS, the bank's own interface, with approval in the ING app. On the phone the user logs in inside the
// browser window, opens the depot and taps "read".

const SAY = {
  connect: { de: 'Verbinde mit der ING …', en: 'Connecting to ING …', fr: 'Connexion à ING …', es: 'Conectando con ING …' },
  login: { de: 'Bei der ING anmelden', en: 'Log in to ING', fr: 'Connexion à ING', es: 'Iniciar sesión en ING' },
  user: { de: 'Zugangsnummer oder Benutzername', en: 'Access number or user name', fr: 'Numéro d’accès ou identifiant', es: 'Número de acceso o usuario' },
  pin: { de: 'Internetbanking-PIN', en: 'Online banking PIN', fr: 'PIN de la banque en ligne', es: 'PIN de banca en línea' },
  memory: { de: 'Danach bestätigst du den Zugriff in der ING-App. Die PIN wird nicht gespeichert.', en: 'You then approve the access in the ING app. The PIN is not stored.', fr: 'Vous confirmez ensuite l’accès dans l’application ING. Le PIN n’est pas enregistré.', es: 'Después confirma el acceso en la app de ING. El PIN no se guarda.' },
  window: { de: 'Anmelden, Depot öffnen, dann „Einlesen“', en: 'Log in, open the depot, then “Read”', fr: 'Connectez-vous, ouvrez le portefeuille, puis « Lire »', es: 'Inicie sesión, abra la cartera y pulse «Leer»' },
  nothing: { de: 'Keine Positionen gefunden. Bitte die Depotübersicht öffnen und noch einmal „Einlesen“ tippen.', en: 'No positions found. Please open the depot overview and tap “Read” again.', fr: 'Aucune position trouvée. Ouvrez l’aperçu du portefeuille et appuyez de nouveau sur « Lire ».', es: 'No se han encontrado posiciones. Abra el resumen de la cartera y pulse «Leer» otra vez.' },
  time: { de: 'Zeit abgelaufen. Bitte noch einmal starten.', en: 'Time is up. Please start again.', fr: 'Délai dépassé. Recommencez.', es: 'Se ha agotado el tiempo. Vuelva a empezar.' },
};
const ERRORS = {
  pin: { de: 'Zugangsdaten ungültig. Bitte Zugangsnummer und PIN prüfen.', en: 'Wrong login data. Please check access number and PIN.', fr: 'Identifiants incorrects. Vérifiez le numéro d’accès et le PIN.', es: 'Datos de acceso incorrectos. Compruebe el número de acceso y el PIN.' },
  locked: { de: 'Der Zugang ist vorübergehend gesperrt. Bitte im Online-Banking der ING entsperren.', en: 'The access is temporarily locked. Please unlock it in ING online banking.', fr: 'L’accès est temporairement bloqué. Débloquez-le dans la banque en ligne ING.', es: 'El acceso está bloqueado temporalmente. Desbloquéelo en la banca en línea de ING.' },
  connection: { de: 'Die ING ist gerade nicht erreichbar.', en: 'ING cannot be reached right now.', fr: 'ING est injoignable pour le moment.', es: 'ING no está disponible en este momento.' },
  timeout: { de: 'Der Zugriff wurde nicht rechtzeitig bestätigt.', en: 'The access was not approved in time.', fr: 'L’accès n’a pas été confirmé à temps.', es: 'El acceso no se ha confirmado a tiempo.' },
  no_depot: { de: 'Die ING meldet kein Depot zu diesem Zugang.', en: 'ING reports no depot for this login.', fr: 'ING n’indique aucun portefeuille pour cet accès.', es: 'ING no indica ninguna cartera para este acceso.' },
  other: { de: 'Der Abruf bei der ING hat nicht geklappt.', en: 'The fetch from ING did not work.', fr: 'La récupération auprès d’ING a échoué.', es: 'La descarga de ING no ha funcionado.' },
};

function number(s) {
  const v = parseFloat(String(s || '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : 0;
}

/** Rows of the depot page as {id, isIsin, text}. */
function positionsOf(rows) {
  return rows.map(({ id, isIsin, text }) => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const name = lines.find((l) => !l.includes(id) && !/^[-+\d.,\s%€$]+$/.test(l) && l.length > 2 && !/^(WKN|ISIN|St(ü|ue)ck|Stk|Kurs|Wert|EUR)$/i.test(l)) || id;
    const m = text.match(/([\d.]+(?:,\d+)?)\s*(?:St(?:ü|ue)ck|Stk\.?)/i) || text.match(/(?:St(?:ü|ue)ck|Stk\.?)\s*:?\s*([\d.]+(?:,\d+)?)/i);
    const shares = m ? number(m[1]) : 0;
    const value = Math.max(0, ...[...text.matchAll(/(-?[\d.]+,\d{2})\s*(?:€|EUR)/g)].map((x) => number(x[1])));
    const buy = text.match(/(?:Einstand|Kaufkurs|Einstandskurs)[^\d]*([\d.]+,\d+)/i);
    return { isin: isIsin ? id : null, wkn: isIsin ? '' : id, name, shares, price: shares > 0 ? Math.round((value / shares) * 10000) / 10000 : 0, buy_price: buy ? number(buy[1]) : 0 };
  }).filter((p) => p.shares > 0);
}

/** Runs inside the page: every row that carries an ISIN or a WKN, with the numbers next to it. */
const readRows = () => {
  const ISIN = /\b([A-Z]{2}[A-Z0-9]{9}\d)\b/, WKN = /WKN[:\s]*([A-Z0-9]{6})\b/;
  const idOf = (t) => (t.match(ISIN) || t.match(WKN) || [])[1];
  const seen = new Set(), out = [];
  for (const el of document.querySelectorAll('body *')) {
    const own = el.innerText || '', id = own.length < 600 && el.children.length < 40 ? idOf(own) : null;
    if (!id || seen.has(id)) continue;
    let row = el;
    for (let i = 0; i < 6 && row.parentElement; i++) {
      const t = row.innerText || '';
      if (/St(ü|ue)ck|Stk\.?/i.test(t) && (t.match(/\d[\d.]*,\d+/g) || []).length >= 2) break;
      row = row.parentElement;
    }
    const text = (row.innerText || '').trim();
    if (idOf(text) !== id) continue;
    seen.add(id);
    out.push({ id, isIsin: ISIN.test(id), text });
  }
  return out;
};

definePlugin({
  async fetch(fw) {
    if (fw.platform === 'phone') {
      await fw.page.open('https://banking.ing.de/app/login', { title: SAY.window, button: true });
      await fw.status(SAY.window, 20);
      for (const end = Date.now() + 600000; Date.now() < end; await fw.sleep(700)) {
        if (!(await fw.page.pressed())) continue;
        const positions = positionsOf((await fw.page.run(readRows)) || []);
        if (positions.length) return { positions };
        await fw.status(SAY.nothing, 30);
      }
      throw new Error(fw.text(SAY.time));
    }
    const { user, pin } = await fw.ask({ title: SAY.login, note: SAY.memory, fields: [
      { name: 'user', type: 'text', label: SAY.user, remember: true }, { name: 'pin', type: 'password', label: SAY.pin }] });
    await fw.status(SAY.connect, 25);
    const { holdings, error } = await fw.fints({ url: 'https://fints.ing.de/fints/', blz: '50010517', bic: 'INGDDEFFXXX', user, pin });
    if (error) throw new Error(fw.text(ERRORS[error] || ERRORS.other));
    return { positions: holdings.filter((h) => h.shares > 0) };
  },
});
if (typeof module !== 'undefined') module.exports = { number, positionsOf };
