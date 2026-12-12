// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const P = require('../analyzer.js');
const SAMPLES = require('../samples.js');

const ids = (r) => r.findings.map((f) => f.id);

test('every sample is classified correctly', () => {
  for (const s of SAMPLES) {
    const r = P.analyze(s.content);
    if (s.phish) assert.ok(r.score >= 50, `${s.id} should be phishing, got ${r.score}: ${ids(r)}`);
    else assert.ok(r.score < 20, `${s.id} should be clean, got ${r.score}: ${ids(r)}`);
  }
});

test('legit URLs stay clean', () => {
  for (const u of ['https://github.com/versex-arch', 'https://www.paypal.com/myaccount/summary', 'https://accounts.google.com/signin', 'https://kaspi.kz/shop', 'https://en.wikipedia.org/wiki/Phishing']) {
    const r = P.analyzeUrl(u);
    assert.ok(r.score < 20, `${u} -> ${r.score} ${ids(r)}`);
  }
});

test('typosquat and look-alikes', () => {
  assert.ok(ids(P.analyzeUrl('https://paypa1.com/login')).includes('lookalike'));
  assert.ok(ids(P.analyzeUrl('https://micros0ft.com')).includes('lookalike'));
  assert.ok(ids(P.analyzeUrl('https://netfliix.com')).includes('typosquat'));
  assert.ok(ids(P.analyzeUrl('https://rnicrosoft.com')).includes('lookalike'));
});

test('brand in subdomain on foreign domain', () => {
  const r = P.analyzeUrl('https://paypal.com.secure-check.top/signin');
  assert.ok(ids(r).includes('brand-mismatch'));
  assert.equal(r.domain, 'secure-check.top');
  assert.ok(r.score >= 50);
});

test('IP, @ trick, port, shortener', () => {
  assert.ok(ids(P.analyzeUrl('http://192.168.4.20/login')).includes('ip-host'));
  assert.ok(ids(P.analyzeUrl('https://google.com@evil.example/x')).includes('at-sign'));
  assert.ok(ids(P.analyzeUrl('http://example.org:8081/')).includes('port'));
  assert.ok(ids(P.analyzeUrl('bit.ly/abc')).includes('shortener'));
});

test('punycode homograph is decoded', () => {
  assert.equal(P.punycodeDecode('mcrosoft-thh'), 'mіcrosoft');
  const r = P.analyzeUrl('https://xn--pple-43d.com');
  assert.equal(r.unicodeHost, 'аpple.com');
  assert.ok(ids(r).includes('idn'));
  assert.ok(r.score >= 50, String(r.score));
});

test('registrable domain handles multi-part suffixes', () => {
  assert.equal(P.registrableDomain('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(P.registrableDomain('www.github.com'), 'github.com');
});

test('defanged URLs work', () => {
  const r = P.analyze('hxxp://paypal-login[.]xyz/verify');
  assert.equal(r.mode, 'url');
  assert.ok(r.score >= 20);
});

test('link text mismatch is detected', () => {
  const r = P.analyzeMessage('Hi <a href="https://evil.example/x">https://www.chase.com</a>');
  assert.ok(r.links[0].findings.some((f) => f.id === 'text-mismatch'));
});

test('open redirect detected', () => {
  const r = P.analyzeUrl('https://www.google.com/url?q=x&url=https://phish.example/login');
  assert.ok(ids(r).includes('open-redirect'));
});

test('MIME base64 email with encoded subject is decoded', () => {
  const body = Buffer.from('<p>Your account has been suspended. Verify your identity:</p><a href="http://paypal.com.secure.top/x">https://paypal.com</a>').toString('base64');
  const eml = [
    'From: =?UTF-8?B?' + Buffer.from('PayPal Сервис').toString('base64') + '?= <info@paypal-help.top>',
    'Subject: =?UTF-8?Q?=D0=A1=D1=80=D0=BE=D1=87=D0=BD=D0=BE?=',
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="XYZ"',
    '',
    '--XYZ',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
    '--XYZ',
    'Content-Type: application/octet-stream; name="scan.pdf.exe"',
    'Content-Disposition: attachment; filename="scan.pdf.exe"',
    'Content-Transfer-Encoding: base64',
    '',
    'AAAA',
    '--XYZ--',
  ].join('\r\n');
  const r = P.analyzeMessage(eml);
  assert.equal(r.subject, 'Срочно');
  assert.ok(r.from.name.includes('Сервис'));
  assert.ok(r.text.includes('suspended'));
  assert.ok(r.findings.some((f) => f.id === 'attachment'));
  assert.ok(r.links[0].findings.some((f) => f.id === 'text-mismatch'));
  assert.ok(r.score >= 50);
});

test('free hosting with brand is caught, no "ups" false positive', () => {
  const r = P.analyzeUrl('https://paypal-login.web.app/');
  assert.ok(ids(r).includes('brand-mismatch'), ids(r).join());
  assert.ok(ids(r).includes('free-host'));
  assert.ok(!ids(P.analyzeUrl('https://startups.com/blog')).some((i) => i.startsWith('brand')));
  assert.ok(ids(P.analyzeUrl('https://abc123.ngrok-free.app/login')).includes('tunnel'));
  assert.ok(ids(P.analyzeUrl('https://docs.google.com/forms/d/e/abc/viewform')).includes('user-content'));
});

test('obfuscated IP', () => {
  const r = P.analyzeUrl('http://3232235777/login');
  assert.ok(ids(r).includes('ip-host'));
});

test('russian, callback, wallet, mixed script, rtl', () => {
  assert.ok(ids(P.analyze('Срочно! Ваша карта заблокирована. Позвоните +7 700 123 45 67')).includes('callback'));
  assert.ok(ids(P.analyze('Send 0.1 BTC to bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq right away to unlock your account')).includes('crypto-wallet'));
  assert.ok(ids(P.analyze('Your Pаypal account is ready')).includes('mixed-script'));
  assert.ok(ids(P.analyze('see attached invoice‮fdp.exe')).includes('rtl-override'));
});

test('actions are produced', () => {
  const r = P.analyze(SAMPLES[0].content);
  assert.ok(r.actions.length >= 2);
});
