# 🔍 PhishLens

**Paste a suspicious email, SMS, DM or link. Get a plain-language breakdown of every red flag, in under a second. Nothing leaves your browser.**

Built for **SourceHacks V1** (Dec 11–12, 2026).

**Live demo:** https://phishlens-ruby.vercel.app

---

## Why

Phishing is one of the most common ways accounts get stolen, and the people most often hit are the least technical: students, parents, grandparents. Most "is this safe?" checkers either:

- give a bare **score with no explanation**, so you learn nothing, or
- make you **upload the email to someone's server**, along with your name, address and account details.

PhishLens does neither. It explains *why* something is suspicious, in words a non-expert understands, and it runs **entirely on your device**.

## Features

### Checker
Paste anything: a bare link, an SMS, a Telegram/Discord message, or a full email. You can also **open or drag in an `.eml` file** (Gmail: ⋮ → *Download message*). PhishLens decodes real MIME email (multipart, base64, quoted-printable, encoded Cyrillic headers) and shows:

- **One clear verdict**: *Looks OK*, *Suspicious* or *Likely phishing*, with a risk score
- **Why**: each red flag in one plain sentence
- **What to do**: concrete next steps based on what was found ("already entered a password? change it…", "never install AnyDesk at a caller's request…")
- Collapsible details: **link breakdown** (the real owner of every address in bold), the **message with red flags marked**, sender checks and attachments
- **Live preview** of any link: a remote sandbox browser (Microlink) opens it and PhishLens shows a screenshot, the final address after redirects and a verdict on that address. The page never runs on your computer, and only the link is sent; message text never leaves the browser
- **Copy report** to send to a friend, parent or IT team

### Spot the Phish (quiz)
14 realistic messages in English and Russian, a mix of scams and real ones. Guess, then see the clues you missed.

## What it detects

| Area | Checks |
|---|---|
| **Links** | look-alike domains (`paypa1.com`, `rnicrosoft.com`), typosquatting (edit distance), **homograph attacks** (Cyrillic `а` in `apple.com`) with a built-in punycode decoder, brand on someone else's domain (`paypal.com.verify.xyz`), **free hosting** (`*.web.app`, `*.netlify.app`, `*.github.io`…), **tunnels** (ngrok, trycloudflare), **trusted-platform abuse** (Google Forms/Sites, IPFS, S3), `@` trick, raw and **disguised IPs** (`http://3232235777`), odd ports, short links, open redirects, abused TLDs, random-looking domains, HTTP, dangerous downloads, link text that lies, defanged URLs |
| **Sender** | SPF / DKIM / DMARC failures, display name vs real address, Reply-To hijack, "Bank Support" on a free mail account, subject claiming a brand the sender isn't |
| **Content** | urgency, threats, requests for passwords / codes / card data / seed phrases, prizes and fees, secrecy, generic greetings (**English + Russian**), **"call this number" scams**, **crypto wallet addresses**, **words mixing Latin and Cyrillic** to dodge filters, invisible characters, the *pressure + ask* combo |
| **HTML & files** | **forms and password fields inside the email**, scripts, auto-redirects, disguised attachments (`invoice.pdf.exe`), **right-to-left override** file names, HTML/SVG attachments |

Brand list covers ~45 commonly impersonated brands, including Kazakhstan/CIS ones: Kaspi, Halyk, eGov, Sber, Gosuslugi, Wildberries, Ozon, OLX.

## How it works

PhishLens is a **transparent rule engine**, not a black-box model. Every point of the score maps to a specific finding with a human explanation, so users learn the pattern instead of blindly trusting a number.

```
input ──► auto-detect (link / message)
            │
            ├─ parseMessage()   headers + body, HTML → text
            ├─ extractLinks()   <a href>, markdown, bare URLs, keeps visible link text
            ├─ analyzeUrl()     per-link: domain parsing, punycode, look-alikes, brands…
            ├─ language rules   regex families with weights
            └─ scoring          weighted sum, capped at 100 → verdict
```

- `analyzer.js`: the engine (pure functions, no dependencies, no network)
- `samples.js`: demo and quiz messages (English + Russian)
- `app.js`, `index.html`, `style.css`: the UI
- `tests/`: Node test suite
- `demo/record_demo.py`: records the demo video automatically (Playwright + ffmpeg)

## Run locally

No build step, no dependencies.

```bash
git clone https://github.com/versex-arch/PhishLens
cd PhishLens
# just open index.html in a browser, or:
python -m http.server 8000
```

Run the tests (Node 18+):

```bash
npm test
```

## Deploy

It's a static site. On Vercel: *New Project → import the repo → Deploy* (no settings needed).

## Limitations

- Heuristics can be fooled; a clean score is not a guarantee. When in doubt, open the official app or website yourself.
- The brand list is curated (about 45 commonly impersonated brands).
- The analysis itself never visits links. Live preview is opt-in per link (automatic for a single pasted link) and uses Microlink's free endpoint, which allows only a few previews per day per visitor (no API key, so nothing secret is shipped in the page).

## Roadmap

- Browser extension that checks links on hover
- Kazakh language rules
- Decode QR codes from screenshots ("quishing")

## License

MIT
