/*
 * PhishLens analyzer engine.
 * Pure functions, no network calls: everything runs locally in the browser (or Node for tests).
 */
(function (root) {
  'use strict';

  // ---------- Reference data ----------

  // Brands that phishers love to impersonate -> their real registrable domains.
  const BRANDS = {
    paypal: ['paypal.com'],
    apple: ['apple.com', 'icloud.com'],
    microsoft: ['microsoft.com', 'live.com', 'outlook.com', 'office.com', 'microsoftonline.com', 'office365.com'],
    google: ['google.com', 'gmail.com', 'youtube.com', 'google.kz', 'google.ru'],
    amazon: ['amazon.com', 'amazon.co.uk', 'amazon.de'],
    netflix: ['netflix.com'],
    facebook: ['facebook.com', 'fb.com'],
    instagram: ['instagram.com'],
    whatsapp: ['whatsapp.com'],
    telegram: ['telegram.org', 't.me'],
    steam: ['steampowered.com', 'steamcommunity.com'],
    discord: ['discord.com', 'discord.gg'],
    roblox: ['roblox.com'],
    linkedin: ['linkedin.com'],
    github: ['github.com'],
    dropbox: ['dropbox.com'],
    docusign: ['docusign.com', 'docusign.net'],
    adobe: ['adobe.com'],
    coinbase: ['coinbase.com'],
    binance: ['binance.com'],
    metamask: ['metamask.io'],
    dhl: ['dhl.com'],
    fedex: ['fedex.com'],
    ups: ['ups.com'],
    usps: ['usps.com'],
    chase: ['chase.com'],
    wellsfargo: ['wellsfargo.com'],
    bankofamerica: ['bankofamerica.com'],
    epicgames: ['epicgames.com'],
    spotify: ['spotify.com'],
    tiktok: ['tiktok.com'],
    booking: ['booking.com'],
    // Kazakhstan / CIS
    kaspi: ['kaspi.kz'],
    halyk: ['halykbank.kz'],
    egov: ['egov.kz'],
    sberbank: ['sberbank.ru', 'sber.ru', 'sberbank.kz'],
    tinkoff: ['tinkoff.ru', 'tbank.ru'],
    gosuslugi: ['gosuslugi.ru'],
    yandex: ['yandex.ru', 'yandex.kz', 'yandex.com', 'ya.ru'],
    wildberries: ['wildberries.ru', 'wildberries.kz', 'wb.ru'],
    ozon: ['ozon.ru', 'ozon.kz'],
    avito: ['avito.ru'],
    olx: ['olx.kz'],
  };

  // How brands are written in message text (other alphabets / spellings).
  const BRAND_ALIASES = {
    kaspi: ['каспи'], halyk: ['халык'], egov: ['егов', 'e-gov'], sberbank: ['сбербанк', 'сбер '], tinkoff: ['тинькофф', 'т-банк'],
    gosuslugi: ['госуслуг'], yandex: ['яндекс'], wildberries: ['вайлдберриз', 'валдбериз'], ozon: ['озон'], avito: ['авито'],
    telegram: ['телеграм'], whatsapp: ['ватсап', 'вотсап'], apple: ['эпл'], steam: ['стим'], microsoft: ['майкрософт'], google: ['гугл'],
  };

  const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly', 'rebrand.ly', 'shorturl.at', 'rb.gy', 'tiny.cc', 'v.gd', 'clck.ru', 'qps.ru', 'u.to', 'surl.li', 'lnkd.in', 's.id'];

  // Platforms where anyone can host a page under a subdomain. For these, the subdomain is the real "owner".
  const HOSTING_SUFFIXES = ['web.app', 'firebaseapp.com', 'github.io', 'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'herokuapp.com', 'glitch.me', 'repl.co', 'replit.app', 'weebly.com', 'wixsite.com', '000webhostapp.com', 'blogspot.com', 'godaddysites.com', 'square.site', 'webflow.io', 'framer.website', 'azurewebsites.net', 'appspot.com', 'onrender.com', 'surge.sh', 'r2.dev', 'firebasestorage.app', 'myshopify.com', 'carrd.co', 'tilda.ws', 'ucoz.ru', 'narod.ru'];
  const TUNNELS = ['ngrok.io', 'ngrok-free.app', 'ngrok.app', 'trycloudflare.com', 'loca.lt', 'serveo.net', 'localtunnel.me', 'tunnelmole.net'];
  // Trusted domains whose user content (forms, files, sites) is abused to host phishing.
  const USER_CONTENT = [
    [/^docs\.google\.com\/forms/, 'Google Forms'], [/^forms\.gle\//, 'Google Forms'], [/^sites\.google\.com\//, 'Google Sites'],
    [/^storage\.googleapis\.com\//, 'Google Cloud Storage'], [/^drive\.google\.com\//, 'Google Drive', 8], [/^[a-z0-9.-]*s3[.-][a-z0-9.-]*amazonaws\.com\//, 'Amazon S3'],
    [/^forms\.office\.com\//, 'Microsoft Forms'], [/^1drv\.ms\//, 'OneDrive', 8], [/^[a-z0-9-]+\.sharepoint\.com\//, 'SharePoint', 8],
    [/^(ipfs\.io|dweb\.link|[a-z0-9.-]*ipfs[a-z0-9.-]*)\/(ipfs|ipns)\//, 'IPFS'], [/^[a-z0-9-]+\.translate\.goog\//, 'Google Translate proxy'],
    [/^t\.me\/[a-z0-9_]+bot/, 'a Telegram bot'],
  ];

  // TLDs frequently abused in phishing (cheap / free registrations).
  const RISKY_TLDS = ['zip', 'mov', 'xyz', 'top', 'tk', 'ml', 'ga', 'cf', 'gq', 'click', 'link', 'country', 'kim', 'work', 'support', 'rest', 'fit', 'cam', 'monster', 'icu', 'buzz', 'sbs', 'cfd', 'lol', 'live', 'cyou', 'bond', 'shop', 'online', 'site', 'pw', 'su'];

  // Multi-part public suffixes (small built-in list, good enough for heuristics).
  const MULTI_SUFFIXES = ['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'com.br', 'co.jp', 'co.in', 'co.kr', 'com.tr', 'com.cn', 'com.mx', 'co.za', 'com.kz', 'org.kz', 'gov.kz', 'edu.kz', 'com.ru', 'com.ua', 'msk.ru', 'spb.ru'];

  const RISKY_ATTACHMENTS = ['exe', 'scr', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'bat', 'cmd', 'ps1', 'jar', 'msi', 'hta', 'iso', 'img', 'vhd', 'lnk', 'docm', 'xlsm', 'pptm', 'html', 'htm', 'svg', 'shtml', 'zip', 'rar', '7z', 'apk', 'one'];

  const PATH_BAIT = ['login', 'log-in', 'signin', 'sign-in', 'verify', 'verification', 'account', 'update', 'secure', 'security', 'unlock', 'confirm', 'password', 'wallet', 'billing', 'invoice', 'recover', 'suspend', 'webscr', 'auth', 'payment', 'refund', 'oplata', 'vhod'];

  // Language patterns in message text: [regex, category]. English + Russian.
  const TEXT_PATTERNS = [
    // urgency / pressure
    [/\b(urgent(ly)?|immediately|right away|asap|within (24|48|72) hours|in the next \d+ (hours|minutes)|final (notice|warning|reminder)|last chance|act now|expires? (today|soon)|time[- ]sensitive)\b/gi, 'urgency'],
    [/(срочно|немедленно|в течение (24|48|72|\d+) (час|минут)|в течени[ие] (суток|часа)|последн(ее|ий|яя) (предупреждение|шанс|напоминание)|истекает сегодня|прямо сейчас|как можно скорее|не откладывайте)/gi, 'urgency'],
    // threats
    [/\b(suspended|suspension|locked|deactivated|disabled|terminated|will be (closed|deleted|removed|blocked)|permanently (closed|deleted)|legal action|unauthori[sz]ed (access|activity|login|sign-in|transaction)|unusual (activity|sign-in)|security alert|password (expires|has expired)|mailbox (is )?full|storage (is )?full)\b/gi, 'threat'],
    [/(заблокирован|блокировк|приостановлен|будет (удал[её]н|закрыт|заблокирован)|подозрительн(ая|ый|ой|ую) (активност|вход|операци|попытк)|несанкционированн|ваш аккаунт взломан|попытка взлома|оформлен кредит|штраф)/gi, 'threat'],
    // credentials / personal data
    [/\b(verify (your|the) (account|identity|information|details)|confirm (your|the) (account|identity|password|details)|update (your )?(payment|billing|account) (info|information|details|method)|enter (your )?(password|pin|ssn|card)|social security|one[- ]time (code|password)|2fa code|verification code|login credentials|seed phrase|recovery phrase|secret phrase|private key|card number|cvv)\b/gi, 'credentials'],
    [/(подтвердите (личность|данные|аккаунт|учетн|учётн|номер|карту)|введите (код|пароль|пин|данные карты|номер карты)|сообщите (код|пароль|данные)|продиктуйте код|назовите код|код из (смс|sms)|cvv|cvc|кодовое слово|паспортные данные|данные (вашей )?карты|seed-фраз|сид-фраз)/gi, 'credentials'],
    // money / reward bait
    [/\b(gift ?cards?|wire transfer|bitcoin|crypto(currency)?|you('ve| have) won|winner|claim your (prize|reward|refund)|refund (is )?pending|tax refund|lottery|inheritance|free (iphone|nitro|robux|v-?bucks|skins?)|unclaimed (funds|package)|customs fee|unpaid (fee|toll|invoice))\b/gi, 'money'],
    [/(вы выиграли|выигрыш|ваш приз|компенсаци|возврат (средств|налога)|подарочн(ые|ую|ый|ых) карт|переведите|перевод на карту|безопасный сч[её]т|резервный сч[её]т|криптовалют|бесплатн(ые|ый|ую) (робукс|скин|нитро|айфон)|лотере|наследств|выплат[ау] (положена|одобрена)|таможенн(ая|ый) (пошлин|сбор))/gi, 'money'],
    // generic greeting
    [/\b(dear (customer|user|client|member|account holder|valued customer|sir\/madam|sir or madam)|hello (customer|user))\b/gi, 'generic'],
    [/(уважаем(ый|ая) (клиент|пользователь|абонент|покупатель)|дорогой клиент)/gi, 'generic'],
    // secrecy
    [/\b(do not (tell|share this with) anyone|keep this (confidential|between us)|don't tell)\b/gi, 'secrecy'],
    [/(не (говорите|сообщайте|рассказывайте) (родственникам|близким|об этом)|держите в тайне|никому не говорите о)/gi, 'secrecy'],
  ];

  const TEXT_WEIGHTS = { urgency: 12, threat: 14, credentials: 20, money: 14, generic: 6, secrecy: 14 };
  const TEXT_LABELS = {
    urgency: 'Pressure & urgency',
    threat: 'Threats about your account',
    credentials: 'Asks for passwords, codes or card data',
    money: 'Money, prize or gift-card bait',
    generic: 'Generic greeting',
    secrecy: 'Asks you to keep it secret',
  };
  const TEXT_WHY = {
    urgency: 'Scammers rush you so you act before you think.',
    threat: 'Fear of losing your account is a favorite hook. Check by opening the official app yourself.',
    credentials: 'Real services never ask for passwords, codes, PINs or seed phrases by message.',
    money: 'Unexpected prizes, refunds, fees and gift-card requests are classic fraud.',
    generic: 'Services you use know your name. "Dear customer" means a mass mailing.',
    secrecy: 'Asking you to keep it secret is a manipulation red flag.',
  };

  // ---------- Helpers ----------

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }

  // RFC 3492 punycode decoder (shows what an xn-- domain really looks like).
  function punycodeDecode(input) {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    let n = 128, i = 0, bias = 72;
    const output = [];
    let basic = input.lastIndexOf('-');
    if (basic < 0) basic = 0;
    for (let j = 0; j < basic; j++) output.push(input.charCodeAt(j));
    const adapt = (delta, numPoints, first) => {
      let k = 0;
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / numPoints);
      for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
      return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
    };
    const digit = (cp) => (cp - 48 < 10 ? cp - 22 : cp - 65 < 26 ? cp - 65 : cp - 97 < 26 ? cp - 97 : base);
    for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length;) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        if (idx >= input.length) throw new Error('bad punycode');
        const d = digit(input.charCodeAt(idx++));
        if (d >= base) throw new Error('bad punycode');
        i += d * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (d < t) break;
        w *= base - t;
      }
      const out = output.length + 1;
      bias = adapt(i - oldi, out, oldi === 0);
      n += Math.floor(i / out);
      i %= out;
      output.splice(i++, 0, n);
    }
    return String.fromCodePoint(...output);
  }

  function toUnicodeHost(host) {
    return String(host || '').split('.').map((label) => {
      if (label.startsWith('xn--')) {
        try { return punycodeDecode(label.slice(4)); } catch (e) { return label; }
      }
      return label;
    }).join('.');
  }

  function registrableDomain(host) {
    const parts = String(host || '').split('.').filter(Boolean);
    if (parts.length <= 2) return parts.join('.');
    const last2 = parts.slice(-2).join('.');
    const last3 = parts.slice(-3).join('.');
    if (HOSTING_SUFFIXES.includes(last3) || TUNNELS.includes(last3)) return parts.slice(-4).join('.');
    if (HOSTING_SUFFIXES.includes(last2) || TUNNELS.includes(last2) || MULTI_SUFFIXES.includes(last2)) return parts.slice(-3).join('.');
    return last2;
  }

  // Map look-alike characters to the letters they imitate.
  const CONFUSABLES = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ɡ': 'g', 'һ': 'h', 'ӏ': 'l', 'к': 'k', 'м': 'm', 'т': 't', 'в': 'b', 'н': 'h', 'ԛ': 'q', 'ԝ': 'w', 'ү': 'y',
    'α': 'a', 'ο': 'o', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x',
  };
  function deconfuse(s) {
    let out = '';
    for (const ch of s) out += CONFUSABLES[ch] || ch;
    return out
      .replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/4/g, 'a').replace(/7/g, 't').replace(/\$/g, 's')
      .replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd');
  }

  function hasNonAscii(s) { return /[^\x00-\x7f]/.test(s); }

  function scriptsIn(s) {
    const set = new Set();
    for (const ch of s) {
      if (/[a-z]/i.test(ch)) set.add('Latin');
      else if (/[Ѐ-ӿ]/.test(ch)) set.add('Cyrillic');
      else if (/[Ͱ-Ͽ]/.test(ch)) set.add('Greek');
      else if (/[^\x00-\x7f]/.test(ch)) set.add('Other');
    }
    return [...set];
  }

  function brandOfDomain(regDomain) {
    for (const [brand, domains] of Object.entries(BRANDS)) if (domains.includes(regDomain)) return brand;
    return null;
  }

  // Does the (deconfused) host mention a brand as a word-ish token? Avoids "groups" -> "ups".
  function hostMentionsBrand(host, brand) {
    const tokens = deconfuse(host).split(/[.\-_]/);
    return tokens.some((t) => t === brand || (brand.length >= 5 && (t.startsWith(brand) || t.endsWith(brand))));
  }

  function textMentionsBrand(lowerText, brand) {
    if (brand.length >= 4 && new RegExp('\\b' + brand + '\\b', 'i').test(lowerText)) return true;
    return (BRAND_ALIASES[brand] || []).some((a) => lowerText.includes(a));
  }

  function finding(id, severity, title, detail, weight, extra) {
    return Object.assign({ id, severity, title, detail, weight }, extra || {});
  }

  function sevFromWeight(w) { return w >= 25 ? 'high' : w >= 12 ? 'medium' : 'low'; }

  function cap(s) {
    const special = { paypal: 'PayPal', github: 'GitHub', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', wellsfargo: 'Wells Fargo', bankofamerica: 'Bank of America', docusign: 'DocuSign', epicgames: 'Epic Games', dhl: 'DHL', ups: 'UPS', usps: 'USPS', egov: 'eGov', olx: 'OLX', tiktok: 'TikTok', metamask: 'MetaMask', sberbank: 'Sber', gosuslugi: 'Gosuslugi' };
    return special[s] || s.charAt(0).toUpperCase() + s.slice(1);
  }

  // ---------- URL analysis ----------

  function normalizeUrlInput(raw) {
    let s = String(raw || '').trim();
    // Defanged URLs used by security people: hxxp://, [.]
    s = s.replace(/^hxxp/i, 'http').replace(/\[\.\]/g, '.').replace(/\(\.\)/g, '.').replace(/\[:\]/g, ':');
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'http://' + s;
    return s;
  }

  function analyzeUrl(raw) {
    const findings = [];
    const input = String(raw || '').trim();
    if (!input) return { input, valid: false, findings, score: 0, verdict: verdictFor(0) };

    if (/^data:/i.test(input)) {
      findings.push(finding('data-uri', 'high', 'Data URI instead of a website', 'The "link" carries a whole page inside itself. It is used to show fake login pages with no real website behind them.', 40));
      return summarizeUrl(input, null, findings);
    }
    if (/^javascript:/i.test(input)) {
      findings.push(finding('js-uri', 'high', 'JavaScript link', 'Clicking this runs code instead of opening a page.', 40));
      return summarizeUrl(input, null, findings);
    }

    let url;
    try { url = new URL(normalizeUrlInput(input)); } catch (e) {
      return { input, valid: false, findings: [finding('invalid', 'low', 'Not a valid link', 'Could not read this as a web address.', 0)], score: 0, verdict: verdictFor(0) };
    }

    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    const unicodeHost = toUnicodeHost(host);
    const reg = registrableDomain(host);
    const regUnicode = toUnicodeHost(reg);
    const labels = host.split('.');
    const tld = labels[labels.length - 1];
    const regLabel = reg.split('.')[0];
    const lowerPath = (url.pathname + url.search).toLowerCase();
    const hostPath = host + url.pathname.toLowerCase();
    const ctx = { url, host, unicodeHost, reg };
    let owner = brandOfDomain(reg);

    // Trusted platform, but the page is user content (forms, files, sites)
    const uc = USER_CONTENT.find(([re]) => re.test(hostPath));
    if (uc) {
      findings.push(finding('user-content', 'medium', `Page hosted on ${uc[1]}`, `The domain is trusted, but the content is made by any user. Phishers use ${uc[1]} to host fake login and payment pages.`, uc[2] || 18));
      owner = null;
    }

    if (url.username || url.password) {
      findings.push(finding('at-sign', 'high', '"@" trick hides the real destination', `Everything before "@" is ignored. "${decodeURIComponent(url.username)}" is decoration; you would actually go to ${host}.`, 35));
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
      const rawHost = (normalizeUrlInput(input).match(/^[a-z]+:\/\/(?:[^@/]*@)?([^/:?#]+)/i) || [])[1] || '';
      const obfuscated = rawHost && rawHost.toLowerCase() !== host;
      findings.push(finding('ip-host', 'high', obfuscated ? 'Disguised IP address' : 'Raw IP address instead of a domain', obfuscated ? `"${rawHost}" is an encoded IP address (${host}). This trick hides a bare server address.` : 'Real companies use their domain name. A bare IP address usually means a temporary or hacked server.', obfuscated ? 40 : 30));
    }

    if (host.includes('xn--') || hasNonAscii(unicodeHost)) {
      const scripts = scriptsIn(unicodeHost.replace(/\./g, ''));
      const mixed = scripts.length > 1;
      findings.push(finding('idn', mixed ? 'high' : 'medium', mixed ? 'Look-alike letters from different alphabets' : 'Non-Latin letters in the domain',
        `It looks like "${unicodeHost}", but the real address is "${host}". ${mixed ? 'Mixing ' + scripts.join(' + ') + ' letters is a homograph attack: letters that look identical but are different.' : 'Make sure this is really the site you expect.'}`,
        mixed ? 35 : 15, { unicodeHost }));
    }

    // Brand impersonation
    if (!owner) {
      const regDeconf = deconfuse(regUnicode.split('.')[0]);
      for (const brand of Object.keys(BRANDS)) {
        if (brand.length < 3) continue;
        const real = BRANDS[brand][0];
        if (regDeconf === brand && regLabel !== brand) {
          findings.push(finding('lookalike', 'high', `Disguised as ${cap(brand)}`, `"${regUnicode}" imitates ${cap(brand)} with look-alike characters (0→o, 1→l, rn→m…). The real site is ${real}.`, 40, { brand }));
          break;
        }
        const names = [brand, ...BRANDS[brand].map((x) => x.split('.')[0])].filter((v, i, a) => a.indexOf(v) === i);
        const typo = names.map((nm) => [nm, levenshtein(regLabel, nm)]).find(([nm, d]) => nm.length >= 5 && d > 0 && d <= (nm.length >= 8 ? 2 : 1));
        if (typo) {
          const realDomain = BRANDS[brand].find((x) => x.startsWith(typo[0] + '.')) || real;
          findings.push(finding('typosquat', 'high', `Typo of ${cap(brand)}`, `"${reg}" is ${typo[1]} letter${typo[1] > 1 ? 's' : ''} away from ${realDomain}. This trick is called typosquatting.`, 35, { brand }));
          break;
        }
        if (brand.length >= 3 && hostMentionsBrand(unicodeHost, brand)) {
          findings.push(finding('brand-mismatch', 'high', `Mentions ${cap(brand)}, but isn't ${cap(brand)}`, `"${brand}" is in the address, but the site actually belongs to "${regUnicode}". The real ${cap(brand)} is ${real}.`, 35, { brand }));
          break;
        }
        if (brand.length >= 4 && deconfuse(url.pathname.toLowerCase()).split(/[\/\-_.]/).includes(brand) && PATH_BAIT.some((w) => lowerPath.includes(w))) {
          findings.push(finding('brand-path', 'medium', `${cap(brand)} login page on a stranger's site`, `The link path pretends to be a ${cap(brand)} page, but the site belongs to "${regUnicode}".`, 20, { brand }));
          break;
        }
      }
    }

    const last2 = labels.slice(-2).join('.'), last3 = labels.slice(-3).join('.');
    if (TUNNELS.includes(last2) || TUNNELS.includes(last3)) {
      findings.push(finding('tunnel', 'high', 'Temporary tunnel address', `${host} is a temporary link to someone's personal computer (a tunnel). Real services never use these.`, 25));
    } else if (HOSTING_SUFFIXES.includes(last2) || HOSTING_SUFFIXES.includes(last3)) {
      findings.push(finding('free-host', 'medium', 'Free website hosting', `Anyone can create a site on ${HOSTING_SUFFIXES.includes(last3) ? last3 : last2} in a minute. Banks and big brands don't host login pages there.`, 12));
    }

    if (SHORTENERS.includes(host) || SHORTENERS.includes(reg)) {
      findings.push(finding('shortener', 'medium', 'Short link hides the destination', `${host} redirects somewhere else. You can't see where you'll end up.`, 12));
    }

    if (RISKY_TLDS.includes(tld) && !owner) {
      findings.push(finding('risky-tld', 'medium', `".${tld}" domain`, `.${tld} domains are cheap or free and heavily used for phishing.`, 12));
    }

    const subCount = labels.length - reg.split('.').length;
    if (subCount >= 3) {
      findings.push(finding('deep-subdomain', 'medium', 'Lots of subdomains', `"${host}" has ${subCount} levels before the real domain. Long chains push the real owner (${reg}) off a phone screen.`, 12));
    }
    if (!regLabel.startsWith('xn--') && (regLabel.match(/-/g) || []).length >= 2) {
      findings.push(finding('hyphens', 'low', 'Many hyphens in the domain', `"${reg}" looks like a throwaway phishing domain (e.g. secure-login-update.com).`, 8));
    }
    if (!owner && !regLabel.startsWith('xn--') && regLabel.length >= 7 && (/[bcdfghjklmnpqrstvwxz]{5,}/.test(regLabel) || (regLabel.match(/[a-z]\d|\d[a-z]/g) || []).length >= 3)) {
      findings.push(finding('random-domain', 'low', 'Random-looking domain name', `"${reg}" looks machine-generated. Throwaway scam sites often have random names.`, 8));
    }

    if (url.protocol === 'http:' && /^(https?|hxxps?):/i.test(input)) {
      findings.push(finding('no-https', 'medium', 'Not encrypted (HTTP)', 'Never type passwords on an http:// page.', 10));
    }
    if (url.port && !['80', '443'].includes(url.port)) {
      findings.push(finding('port', 'medium', `Unusual port :${url.port}`, 'Normal websites don\'t need a port in the address. Often a home-made or hacked server.', 10));
    }

    const bait = PATH_BAIT.filter((w) => lowerPath.includes(w));
    if (bait.length && !owner) {
      findings.push(finding('path-bait', bait.length >= 2 ? 'medium' : 'low', 'Login/verify words in the link', `Contains ${bait.slice(0, 3).map((b) => '"' + b + '"').join(', ')} on an unknown site, which suggests a fake sign-in page.`, bait.length >= 2 ? 12 : 6));
    }

    const fileMatch = url.pathname.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
    if (fileMatch && RISKY_ATTACHMENTS.includes(fileMatch[1]) && !['html', 'htm', 'shtml'].includes(fileMatch[1])) {
      findings.push(finding('file-download', 'high', `Downloads a .${fileMatch[1]} file`, 'This file type can run code or hide malware.', 25));
    }

    if (/%[0-9a-f]{2}/i.test(url.hostname) || (input.match(/%[0-9a-f]{2}/gi) || []).length > 6) {
      findings.push(finding('encoding', 'low', 'Heavily encoded characters', 'Lots of %-codes can hide where a link really goes.', 6));
    }

    const redirectParam = [...url.searchParams.entries()].find(([k, v]) => /^(url|q|redirect|redirect_uri|redirect_url|next|goto|dest|destination|continue|return|returnurl|r|u|link|target)$/i.test(k) && /^(https?:|\/\/|www\.)/i.test(v));
    if (redirectParam) {
      let target = redirectParam[1];
      try { target = new URL(normalizeUrlInput(target)).hostname; } catch (e) { /* keep raw */ }
      if (target && registrableDomain(target) !== reg) {
        findings.push(finding('open-redirect', 'medium', 'Bounces you to another site', `This link sends you on to "${target}". Trusted sites are used as a springboard to phishing pages.`, 14, { redirectTarget: target }));
      }
    }

    if (input.length > 120) findings.push(finding('long', 'low', 'Very long link', 'Long links bury the important part (the domain) where you won\'t read it.', 5));

    return summarizeUrl(input, ctx, findings, owner);
  }

  function summarizeUrl(input, ctx, findings, owner) {
    let score = findings.reduce((s, f) => s + f.weight, 0);
    if (owner && !findings.some((f) => f.severity === 'high')) score = Math.min(score, 10);
    score = Math.min(100, score);
    return {
      input,
      valid: true,
      host: ctx ? ctx.host : null,
      unicodeHost: ctx ? ctx.unicodeHost : null,
      domain: ctx ? ctx.reg : null,
      knownBrand: owner || null,
      findings: findings.sort((a, b) => b.weight - a.weight),
      score,
      verdict: verdictFor(score),
    };
  }

  // ---------- Email / MIME parsing ----------

  function bytesFromBinaryString(s) {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
  }
  function decodeBytes(bytes, charset) {
    const cs = (charset || 'utf-8').toLowerCase().replace(/^"|"$/g, '');
    try { return new TextDecoder(cs).decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  }
  function b64ToBytes(s) {
    try { return bytesFromBinaryString(atob(s.replace(/[^A-Za-z0-9+/=]/g, ''))); } catch (e) { return new Uint8Array(0); }
  }
  function qpToBytes(s) {
    const t = s.replace(/=\r?\n/g, '');
    const out = [];
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '=' && /^[0-9A-F]{2}$/i.test(t.substr(i + 1, 2))) { out.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; }
      else {
        const code = t.charCodeAt(i);
        if (code < 128) out.push(code);
        else out.push(...new TextEncoder().encode(t[i]));
      }
    }
    return new Uint8Array(out);
  }
  // =?UTF-8?B?...?= encoded words in headers
  function decodeEncodedWords(s) {
    if (!s) return s;
    return s.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=(\s+(?==\?))?/gi, (m, cs, enc, txt) => {
      const bytes = enc.toLowerCase() === 'b' ? b64ToBytes(txt) : qpToBytes(txt.replace(/_/g, ' '));
      return decodeBytes(bytes, cs);
    });
  }
  function headerParam(value, name) {
    const m = String(value || '').match(new RegExp(name + '\\*?\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))', 'i'));
    if (!m) return '';
    let v = m[1] != null ? m[1] : m[2];
    if (/^utf-8''/i.test(v)) { try { v = decodeURIComponent(v.replace(/^utf-8''/i, '')); } catch (e) { /* keep */ } }
    return decodeEncodedWords(v);
  }

  function parseHeaderBlock(lines) {
    const headers = {};
    let last = null, i = 0, count = 0;
    for (; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim() === '') break;
      const m = line.match(/^([A-Za-z][A-Za-z0-9-]*):\s*(.*)$/);
      if (m) {
        last = m[1].toLowerCase();
        headers[last] = headers[last] != null ? headers[last] + '\n' + m[2] : m[2];
        count++;
      } else if (/^\s/.test(line) && last) {
        headers[last] += ' ' + line.trim();
      } else break;
    }
    return { headers, end: i, count };
  }

  function parseEntity(raw, out, depth) {
    const lines = raw.split('\n');
    const { headers, end } = parseHeaderBlock(lines);
    const body = lines.slice(end + 1).join('\n');
    const ct = (headers['content-type'] || 'text/plain').toLowerCase();
    const type = ct.split(';')[0].trim();
    if (type.startsWith('multipart/') && depth < 6) {
      const boundary = headerParam(headers['content-type'], 'boundary');
      if (boundary) {
        const segs = body.split('--' + boundary);
        for (let i = 1; i < segs.length; i++) {
          let seg = segs[i];
          if (seg.startsWith('--')) break;
          seg = seg.replace(/^[ \t]*\n/, '');
          parseEntity(seg, out, depth + 1);
        }
        return;
      }
    }
    const cte = (headers['content-transfer-encoding'] || '').toLowerCase().trim();
    const charset = headerParam(headers['content-type'], 'charset');
    const filename = headerParam(headers['content-disposition'], 'filename') || headerParam(headers['content-type'], 'name');
    const isAttachment = !!filename || /attachment/i.test(headers['content-disposition'] || '');
    let text = '';
    if (!isAttachment || type.startsWith('text/')) {
      if (cte === 'base64') text = decodeBytes(b64ToBytes(body), charset);
      else if (cte === 'quoted-printable') text = decodeBytes(qpToBytes(body), charset);
      else text = body;
    }
    out.push({ type, filename, isAttachment, text });
  }

  function parseMessage(raw) {
    const text = String(raw || '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    let headers = {};
    let body = text, html = '', plain = text;
    const attachments = [];
    if (/^[A-Za-z-]+:\s/.test(lines[0] || '')) {
      const hb = parseHeaderBlock(lines);
      if (hb.count >= 1 && (hb.headers.from || hb.headers.subject || hb.headers.to || hb.headers.received)) {
        headers = hb.headers;
        const ct = (headers['content-type'] || '').toLowerCase();
        if (ct.startsWith('multipart/') || /base64|quoted-printable/i.test(headers['content-transfer-encoding'] || '')) {
          const parts = [];
          parseEntity(text, parts, 0);
          const htmlParts = parts.filter((p) => p.type === 'text/html' && !p.isAttachment);
          const plainParts = parts.filter((p) => p.type === 'text/plain' && !p.isAttachment);
          html = htmlParts.map((p) => p.text).join('\n');
          plain = plainParts.map((p) => p.text).join('\n');
          parts.filter((p) => p.filename).forEach((p) => attachments.push(p.filename));
          body = html || plain;
        } else {
          body = lines.slice(hb.end + 1).join('\n').replace(/^\n+/, '');
          const fname = headerParam(headers['content-type'], 'name') || headerParam(headers['content-disposition'], 'filename');
          if (fname) attachments.push(fname);
          if (/<(html|body|div|p|a|table)\b/i.test(body)) html = body;
          plain = body;
        }
        for (const k of ['from', 'subject', 'reply-to', 'to', 'sender']) if (headers[k]) headers[k] = decodeEncodedWords(headers[k]);
      }
    }
    if (!html && /<(html|body|a|div|table|form)\b/i.test(body)) html = body;
    return { headers, body, html, plain, attachments };
  }

  function parseAddress(value) {
    if (!value) return null;
    const v = String(value).split('\n')[0].trim();
    const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
    const email = (m ? m[2] : (v.match(/[^\s<>"]+@[^\s<>"]+/) || [v])[0]).trim().toLowerCase();
    const name = m ? m[1].trim() : '';
    const domain = email.includes('@') ? email.split('@').pop() : '';
    return { name, email, domain };
  }

  function decodeEntities(s) {
    return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
      .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)));
  }

  function extractLinks(body) {
    const links = [];
    const seen = new Set();
    const aRe = /<a\b[^>]*?href\s*=\s*["']?([^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(body))) {
      const href = decodeEntities(m[1]).trim();
      if (/^(mailto|tel|#|cid):/i.test(href) || href.startsWith('#')) continue;
      const text = decodeEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      links.push({ href, text, kind: 'html' });
      seen.add(href);
    }
    // <form action="..."> targets
    const fRe = /<form\b[^>]*?action\s*=\s*["']?([^"'\s>]+)/gi;
    while ((m = fRe.exec(body))) {
      const href = decodeEntities(m[1]);
      if (!seen.has(href) && /^https?:/i.test(href)) { links.push({ href, text: '', kind: 'form' }); seen.add(href); }
    }
    const mdRe = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi;
    while ((m = mdRe.exec(body))) {
      if (!seen.has(m[2])) { links.push({ href: m[2], text: m[1], kind: 'md' }); seen.add(m[2]); }
    }
    const urlRe = /\b((?:https?|hxxps?):\/\/[^\s<>"')\]]+|www\.[^\s<>"')\]]+|(?:[a-z0-9-]+(?:\[\.\]|\.))+[a-z]{2,}\/[^\s<>"')\]]*)/gi;
    const stripped = body.replace(aRe, ' ').replace(/<[^>]+>/g, ' ');
    while ((m = urlRe.exec(stripped))) {
      const href = decodeEntities(m[1]).replace(/[.,;:!?]+$/, '');
      if (!seen.has(href)) { links.push({ href, text: '', kind: 'bare' }); seen.add(href); }
    }
    return links;
  }

  function plainText(body) {
    return decodeEntities(body.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<head[\s\S]*?<\/head>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d|table)>/gi, '\n').replace(/<[^>]+>/g, ''))
      .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ---------- Message analysis ----------

  function analyzeMessage(raw) {
    const parsed = parseMessage(raw);
    const { headers } = parsed;
    const text = parsed.html ? plainText(parsed.html) : plainText(parsed.plain || parsed.body);
    const fullText = ((headers.subject || '') + '\n' + text);
    const lowerText = fullText.toLowerCase();
    const findings = [];
    const highlights = [];

    // --- Header checks ---
    const from = parseAddress(headers.from);
    const replyTo = parseAddress(headers['reply-to']);
    const returnPath = parseAddress(headers['return-path']);
    const fromReg = from && from.domain ? registrableDomain(from.domain) : null;
    const fromBrand = fromReg ? brandOfDomain(fromReg) : null;

    if (from && from.domain) {
      const fromUrl = analyzeUrl(from.domain);
      const impersonation = fromUrl.findings.find((f) => ['lookalike', 'typosquat', 'brand-mismatch', 'idn'].includes(f.id));
      if (impersonation) findings.push(finding('sender-lookalike', 'high', 'Sender address is a fake', `Sent from "${toUnicodeHost(from.domain)}". ${impersonation.detail}`, 35));
      const nameLower = (from.name || '').toLowerCase();
      const nameDeconf = deconfuse(nameLower.replace(/\s+/g, ''));
      for (const [brand, domains] of Object.entries(BRANDS)) {
        if ((brand.length >= 4 && nameDeconf.includes(brand)) || (BRAND_ALIASES[brand] || []).some((a) => nameLower.includes(a.trim()))) {
          if (!domains.includes(fromReg)) findings.push(finding('display-name', 'high', `Name says ${cap(brand)}, address doesn't`, `The sender calls itself "${from.name}" but really writes from ${from.email}. Anyone can type any name.`, 30));
          break;
        }
      }
      if (/^(gmail|yahoo|outlook|hotmail|mail|yandex|proton|protonmail|icloud|aol|bk|inbox|list|rambler|gmx)\.(com|ru|me|kz|de)$/.test(from.domain) && /\b(bank|support|security|team|service|billing|admin|help ?desk|it department|director|office|department)\b|(банк|поддержк|служба|безопасност|администрац)/i.test(from.name || '')) {
        findings.push(finding('freemail', 'medium', 'Official-sounding name on a free email', `"${from.name}" writes from a free ${from.domain} address. Real teams use their company's domain.`, 15));
      }
    }
    if (from && replyTo && replyTo.domain && registrableDomain(replyTo.domain) !== fromReg) {
      findings.push(finding('reply-to', 'high', 'Replies go to someone else', `It's "from" ${from.email}, but hitting Reply sends your answer to ${replyTo.email}.`, 25));
    }
    if (from && returnPath && returnPath.domain && fromReg && registrableDomain(returnPath.domain) !== fromReg) {
      findings.push(finding('return-path', 'low', 'Bounce address is a different domain', `Return-Path is ${returnPath.email}. Normal for mailing services, also common in spoofed mail.`, 5));
    }
    const auth = (headers['authentication-results'] || '') + ' ' + (headers['arc-authentication-results'] || '') + ' ' + (headers['received-spf'] || '');
    if (auth.trim()) {
      const fails = [];
      const spf = auth.match(/spf=(\w+)/i) || (headers['received-spf'] || '').match(/^\s*(fail|softfail|neutral|none|pass)/i);
      const dkim = auth.match(/dkim=(\w+)/i);
      const dmarc = auth.match(/dmarc=(\w+)/i);
      if (spf && !/pass/i.test(spf[1])) fails.push('SPF=' + spf[1]);
      if (dkim && !/pass/i.test(dkim[1])) fails.push('DKIM=' + dkim[1]);
      if (dmarc && !/pass|bestguesspass/i.test(dmarc[1])) fails.push('DMARC=' + dmarc[1]);
      if (fails.length) findings.push(finding('auth-fail', 'high', 'Email failed sender checks', `${fails.join(', ')}. The mail server could not confirm this really came from ${from ? from.domain : 'the claimed sender'}.`, 30));
      else if (spf || dkim || dmarc) findings.push(finding('auth-pass', 'info', 'Sender checks passed', 'SPF/DKIM/DMARC passed: it really came from this domain. That doesn\'t prove the domain itself is honest.', 0));
    }

    // --- Language checks ---
    const hitsByCat = {};
    for (const [re, cat] of TEXT_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(fullText))) {
        (hitsByCat[cat] = hitsByCat[cat] || []).push(m[0]);
        highlights.push({ phrase: m[0], cat });
        if (m[0] === '') re.lastIndex++;
      }
    }
    for (const [cat, hits] of Object.entries(hitsByCat)) {
      const uniq = [...new Set(hits.map((h) => h.toLowerCase().trim()))];
      const w = Math.min(TEXT_WEIGHTS[cat] + (uniq.length - 1) * 3, TEXT_WEIGHTS[cat] + 8);
      findings.push(finding('lang-' + cat, sevFromWeight(w), TEXT_LABELS[cat], `${TEXT_WHY[cat]} Found: ${uniq.slice(0, 4).map((h) => '"' + h + '"').join(', ')}${uniq.length > 4 ? '…' : ''}.`, w, { phrases: uniq }));
    }

    // Call-back scams: "call this number"
    const callRe = /(call|phone|contact|dial|позвоните|звоните|перезвоните|наберите)[^\n]{0,50}?(\+?\d[\d\s\-().]{8,}\d)/gi;
    const callM = callRe.exec(fullText);
    if (callM && (hitsByCat.threat || hitsByCat.money || hitsByCat.urgency)) {
      findings.push(finding('callback', 'high', 'Asks you to call a phone number', `"${callM[2].trim()}". Fake support lines are how scammers get you to install remote-access apps or read out codes. Use the number from the official site or your card.`, 20));
      highlights.push({ phrase: callM[2].trim(), cat: 'credentials' });
    }

    // Crypto wallet addresses
    const wallet = fullText.match(/\b(bc1[a-z0-9]{25,59}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|0x[a-fA-F0-9]{40}|T[1-9A-HJ-NP-Za-km-z]{33})\b/);
    if (wallet) {
      findings.push(finding('crypto-wallet', 'high', 'Contains a crypto wallet address', `"${wallet[0].slice(0, 12)}…". Crypto payments can't be reversed, which is why scammers ask for them.`, 22));
      highlights.push({ phrase: wallet[0], cat: 'credentials' });
    }

    // Words that mix alphabets to dodge spam filters, e.g. "Pаypal" with a Cyrillic а
    const mixedWords = [...new Set((fullText.match(/[\p{L}]+/gu) || []).filter((w) => w.length >= 3 && /[a-z]/i.test(w) && /[Ѐ-ӿ]/.test(w)))];
    if (mixedWords.length) {
      findings.push(finding('mixed-script', 'medium', 'Words disguised with mixed alphabets', `${mixedWords.slice(0, 3).map((w) => '"' + w + '"').join(', ')} mix Latin and Cyrillic letters that look the same. This is done to sneak past spam filters.`, 18));
      mixedWords.forEach((w) => highlights.push({ phrase: w, cat: 'credentials' }));
    }

    // Invisible / direction-flipping characters
    if (/‮|‭/.test(raw)) {
      findings.push(finding('rtl-override', 'high', 'Hidden text-reversing character', 'A special Unicode character flips text direction so "invoice‮fdp.exe" displays as "invoiceexe.pdf". Classic malware trick.', 35));
    }
    const zw = (fullText.match(/[​-‍⁠­]/g) || []).length;
    if (zw >= 3) findings.push(finding('zero-width', 'low', 'Invisible characters inside words', `${zw} invisible characters break up words so filters can't read them.`, 8));

    // HTML tricks
    const html = parsed.html || '';
    if (html) {
      if (/<form\b/i.test(html)) findings.push(finding('html-form', 'high', 'Form inside the email', 'The message has fields you can fill in right in your mailbox. Real companies never collect data this way.', 30));
      if (/<input\b[^>]*type\s*=\s*["']?password/i.test(html)) findings.push(finding('html-password', 'high', 'Password box inside the email', 'There is a password field in the message itself.', 30));
      if (/<script\b|\bon(load|click|error|mouseover)\s*=/i.test(html)) findings.push(finding('html-script', 'medium', 'Hidden scripts in the email', 'The HTML contains code. Mail apps usually block it, but legit emails don\'t need it.', 12));
      if (/<meta[^>]+http-equiv\s*=\s*["']?refresh/i.test(html)) findings.push(finding('html-refresh', 'medium', 'Auto-redirect code', 'If opened in a browser, this page redirects automatically to another site.', 15));
    }

    // --- Attachments ---
    const attachRe = /\b[\w\-‮]{1,60}\.(?:pdf|docx?|xlsx?|jpe?g|png|txt)?\.?(exe|scr|js|vbs|bat|cmd|ps1|jar|msi|hta|iso|img|vhd|lnk|docm|xlsm|pptm|zip|rar|7z|apk)\b/gi;
    const attachCandidates = new Set(parsed.attachments);
    let am;
    while ((am = attachRe.exec(text))) attachCandidates.add(am[0].trim());
    const seenAttach = new Set();
    for (const name of attachCandidates) {
      if (seenAttach.has(name.toLowerCase())) continue;
      seenAttach.add(name.toLowerCase());
      const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1];
      if (!ext || !RISKY_ATTACHMENTS.includes(ext.toLowerCase())) continue;
      const doubleExt = /\.(pdf|docx?|xlsx?|jpe?g|png|txt)\.[a-z0-9]+$/i.test(name);
      const isHtml = /^(html?|shtml|svg)$/i.test(ext);
      findings.push(finding('attachment', isHtml ? 'medium' : 'high',
        doubleExt ? `Disguised attachment: ${name}` : isHtml ? `Web page as an attachment: ${name}` : `Dangerous attachment: ${name}`,
        doubleExt ? 'A double extension makes a program look like a document. Windows hides the last part.' : isHtml ? 'HTML/SVG attachments open a local fake login page that link scanners never see.' : `.${ext} files can run code or hide malware.`,
        doubleExt ? 35 : isHtml ? 20 : 25));
      highlights.push({ phrase: name, cat: 'attachment' });
    }

    // --- Links ---
    const links = extractLinks(parsed.html || parsed.body).slice(0, 30);
    const linkReports = links.map((l) => {
      const r = analyzeUrl(l.href);
      if (l.kind === 'form' && r.valid) {
        r.findings.unshift(finding('form-target', 'high', 'Form sends your data here', `Whatever you type in the email's form goes to ${r.host}.`, 25));
        r.score = Math.min(100, r.score + 25);
      }
      if (l.text && r.valid && r.domain) {
        const shownMatch = l.text.match(/((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,})(?:[\/\s]|$)/i);
        if (shownMatch) {
          let shownHost = '';
          try { shownHost = new URL(normalizeUrlInput(shownMatch[1])).hostname.toLowerCase(); } catch (e) { /* ignore */ }
          if (shownHost && registrableDomain(shownHost) !== r.domain) {
            r.findings.unshift(finding('text-mismatch', 'high', 'Link text lies about the destination', `It shows "${l.text}" but actually opens ${r.unicodeHost}.`, 35));
            r.score = Math.min(100, r.score + 35);
          }
        }
      }
      r.verdict = verdictFor(r.score);
      return Object.assign({ text: l.text, kind: l.kind }, r);
    });
    linkReports.sort((a, b) => b.score - a.score);
    const worstLink = linkReports[0];
    if (worstLink && worstLink.score >= 20) {
      findings.push(finding('bad-link', worstLink.score >= 50 ? 'high' : 'medium', `Dangerous link: ${worstLink.unicodeHost || worstLink.input}`, `${worstLink.findings[0] ? worstLink.findings[0].title + '. ' : ''}See "Links" for details.`, Math.round(worstLink.score * 0.6)));
    }
    const shortLink = linkReports.find((l) => l.findings.some((f) => f.id === 'shortener'));
    if (shortLink && !(worstLink && worstLink.score >= 20 && worstLink === shortLink)) {
      findings.push(finding('short-link', 'medium', 'Hidden destination (short link)', `${shortLink.input} hides where it goes. Real banks and delivery services link to their own domain.`, 15));
    }
    const badLinks = linkReports.filter((l) => l.score >= 20).length;
    if (badLinks >= 2) findings.push(finding('many-bad-links', 'medium', `${badLinks} suspicious links`, 'More than one link has red flags.', 8));

    // Talks about a brand, but the sender / links belong to someone else
    const alreadyImpersonation = findings.some((f) => /^(sender-lookalike|display-name)$/.test(f.id));
    if (!alreadyImpersonation) {
      for (const [brand, domains] of Object.entries(BRANDS)) {
        if (brand.length < 3 || !textMentionsBrand(lowerText, brand)) continue;
        const linksOk = linkReports.some((l) => l.domain && domains.includes(l.domain));
        if (from && fromReg && !domains.includes(fromReg) && !fromBrand && (headers.subject || '').toLowerCase().includes(brand)) {
          findings.push(finding('brand-sender', 'medium', `Claims to be ${cap(brand)}, sent from ${fromReg}`, `The subject talks about ${cap(brand)}, but the email comes from an unrelated domain.`, 15));
          break;
        }
        if (linkReports.length && !linksOk && linkReports.some((l) => l.score >= 12)) {
          findings.push(finding('brand-no-link', 'medium', `About ${cap(brand)}, but links go elsewhere`, `None of the links go to ${domains[0]}.`, 12));
          break;
        }
      }
    }

    // The classic formula: pressure + ask
    const cats = Object.keys(hitsByCat);
    const has = (id) => findings.some((f) => f.id === id);
    const hasPressure = cats.includes('urgency') || cats.includes('threat');
    const hasAsk = cats.includes('credentials') || cats.includes('money') || badLinks > 0 || has('short-link') || has('callback') || has('crypto-wallet') || has('html-form') || has('attachment');
    if (hasPressure && hasAsk) {
      findings.push(finding('combo', 'high', 'Classic scam formula', 'Pressure ("act now", "account blocked") plus an ask (click, log in, pay, call). Almost every phishing message is built this way.', 15));
    }

    let score = Math.min(100, Math.round(findings.reduce((s, f) => s + f.weight, 0)));
    findings.sort((a, b) => b.weight - a.weight);

    const result = {
      headers, from, replyTo,
      subject: headers.subject || null,
      text, links: linkReports, attachments: [...seenAttach].length ? [...attachCandidates] : [],
      highlights, findings, score, verdict: verdictFor(score),
    };
    result.actions = actionsFor(result);
    return result;
  }

  function verdictFor(score) {
    if (score >= 50) return { level: 'danger', label: 'Likely phishing', advice: 'Don\'t click, don\'t reply, don\'t open attachments.' };
    if (score >= 20) return { level: 'warn', label: 'Suspicious', advice: 'Don\'t use its links. Check through the official app or website instead.' };
    return { level: 'ok', label: 'Looks OK', advice: 'No major red flags found. Still, no tool catches everything.' };
  }

  // Concrete next steps, based on what was found.
  function actionsFor(r) {
    const has = (re) => r.findings.some((f) => re.test(f.id));
    const out = [];
    if (r.verdict.level === 'ok') {
      out.push('If anything still feels off, open the official app or type the website address yourself.');
      return out;
    }
    out.push('Don\'t click the links or reply. Open the official app or type the address yourself to check.');
    if (has(/^(lang-credentials|html-form|html-password|form-target)$/)) out.push('Already entered a password? Change it now on the real site and turn on two-factor authentication.');
    if (has(/^(lang-money|crypto-wallet|lang-credentials)$/)) out.push('Shared card details or paid? Call your bank using the number on your card and block the card.');
    if (has(/^(callback)$/)) out.push('Never install apps (AnyDesk, TeamViewer…) at a caller\'s request. Hang up and call the official number.');
    if (has(/^(attachment|rtl-override)$/)) out.push('Opened the attachment? Disconnect from the internet and run an antivirus scan.');
    if (has(/^(display-name|sender-lookalike|brand-)/)) out.push('Report it to the real company: most have a phishing@ or abuse@ address.');
    out.push('Use your mail app\'s "Report phishing" button, then delete the message.');
    return out;
  }

  // Auto-detect: a single token that looks like a URL -> URL mode; otherwise message mode.
  function analyze(raw) {
    const s = String(raw || '').trim();
    if (s && !/\s/.test(s) && (/^(https?|hxxps?|data|javascript):/i.test(s) || /^[^@\s]+(\.|\[\.\])[a-z]{2,}([\/:?#]|$)/i.test(s))) {
      const r = analyzeUrl(s);
      r.actions = r.valid ? actionsFor(r) : [];
      return Object.assign({ mode: 'url' }, r);
    }
    return Object.assign({ mode: 'message' }, analyzeMessage(s));
  }

  const api = { analyze, analyzeUrl, normalizeUrlInput, analyzeMessage, parseMessage, extractLinks, registrableDomain, toUnicodeHost, punycodeDecode, levenshtein, deconfuse, verdictFor, decodeEncodedWords, BRANDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PhishLens = api;
})(typeof window !== 'undefined' ? window : globalThis);
