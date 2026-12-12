"""
PhishLens demo video recorder.

Opens the PhishLens site in a headless browser, plays a scripted demo
(animated cursor, typing, zooms, smooth scrolling, captions, title cards)
and saves it as an MP4 video.

Setup (once):
    pip install playwright imageio-ffmpeg
    python -m playwright install chromium

Run:
    python record_demo.py
    python record_demo.py --site https://phishlens-ruby.vercel.app --out PhishLens_demo.mp4
    python record_demo.py --no-preview        # skip the live-preview scene (needs internet)
"""
import argparse
import asyncio
import base64
import os
import shutil
import subprocess
import sys
import tempfile
import time

from playwright.async_api import async_playwright

try:
    import imageio_ffmpeg
    FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:  # fall back to ffmpeg on PATH
    FFMPEG = shutil.which("ffmpeg") or "ffmpeg"

W, H, SCALE, FPS = 1024, 576, 1.875, 30  # 1920x1080 output, large readable UI

# A real-looking phishing .eml (base64 body, encoded Cyrillic headers) for the file-drop scene.
DEMO_EML = """From: =?UTF-8?B?0KHQu9GD0LbQsdCwINCx0LXQt9C+0L/QsNGB0L3QvtGB0YLQuCBLYXNwaQ==?= <security@kaspi-bank-kz.top>
Subject: =?UTF-8?B?0JLQsNGIINCw0LrQutCw0YPQvdGCINC30LDQsdC70L7QutC40YDQvtCy0LDQvQ==?=
Authentication-Results: mx.mail.kz; spf=softfail; dkim=none; dmarc=fail
MIME-Version: 1.0
Content-Type: multipart/alternative; boundary="b1"

--b1
Content-Type: text/html; charset=utf-8
Content-Transfer-Encoding: base64

PHA+0KPQstCw0LbQsNC10LzRi9C5INC60LvQuNC10L3RgiE8L3A+PHA+0JzRiyDQvtCx0L3QsNGA0YPQttC40LvQuCDQv9C+0LTQvtC30YDQuNGC0LXQu9GM0L3Ri9C5INCy0YXQvtC0LiDQodGA0L7Rh9C90L4g0L/QvtC00YLQstC10YDQtNC40YLQtSDQtNCw0L3QvdGL0LUg0LrQsNGA0YLRizo8L3A+PHA+PGEgaHJlZj0iaHR0cDovL2thc3BpLWJhbmsta3oudG9wL3ZlcmlmeSI+aHR0cHM6Ly9rYXNwaS5rejwvYT48L3A+
--b1--
"""

# Everything drawn on top of the site during the demo: cursor, click ripples, captions, title cards, zoom.
OVERLAY_JS = r"""
(() => {
  if (window.__demo) return;
  const css = `
  #dm-cursor{position:fixed;left:-60px;top:-60px;width:26px;height:26px;z-index:2147483647;pointer-events:none;
    transition:left .7s cubic-bezier(.4,0,.2,1),top .7s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
  .dm-ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #2f6bff;z-index:2147483646;
    pointer-events:none;animation:dmr .55s ease-out forwards}
  @keyframes dmr{to{transform:scale(3.4);opacity:0}}
  #dm-cap{position:fixed;left:50%;bottom:34px;transform:translate(-50%,24px);opacity:0;z-index:2147483645;pointer-events:none;
    max-width:min(86vw,980px);padding:14px 24px;border-radius:14px;background:rgba(14,15,18,.9);color:#fff;text-align:center;
    font:600 21px/1.35 "Segoe UI",Inter,system-ui,sans-serif;letter-spacing:-.01em;box-shadow:0 10px 30px rgba(0,0,0,.25);
    transition:opacity .35s ease,transform .35s ease}
  #dm-cap.on{opacity:1;transform:translate(-50%,0)}
  #dm-cap b{color:#7cf0b4;font-weight:700}
  #dm-card{position:fixed;inset:0;z-index:2147483644;display:grid;place-items:center;background:#0d0e11;color:#fff;
    opacity:0;pointer-events:none;transition:opacity .5s ease;font-family:"Segoe UI",Inter,system-ui,sans-serif;text-align:center}
  #dm-card.on{opacity:1}
  #dm-card .in{animation:dmin .9s cubic-bezier(.2,.8,.2,1) both;padding:0 60px}
  @keyframes dmin{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}
  #dm-card h1{font-size:64px;margin:0 0 10px;letter-spacing:-.03em;display:flex;gap:18px;align-items:center;justify-content:center}
  #dm-card h2{font-size:38px;line-height:1.15;margin:0 0 18px;letter-spacing:-.02em;max-width:1000px}
  #dm-card p{font-size:22px;color:#a9adb8;margin:6px 0}
  #dm-card .acc{color:#7cf0b4}
  #dm-card .red{color:#ff6b6b}
  #dm-card svg{width:70px;height:70px}
  main{transition:transform .9s cubic-bezier(.4,0,.2,1)}
  `;
  const st = document.createElement('style'); st.textContent = css;
  let root = document.documentElement;
  const add = () => {
    root = document.documentElement;
    root.appendChild(st);
    const c = document.createElement('div'); c.id = 'dm-cursor';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    root.appendChild(c);
    const cap = document.createElement('div'); cap.id = 'dm-cap'; root.appendChild(cap);
    const card = document.createElement('div'); card.id = 'dm-card'; root.appendChild(card);
  };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  window.__demo = {
    move(x, y) { const c = document.getElementById('dm-cursor'); c.style.left = x + 'px'; c.style.top = y + 'px'; },
    ripple(x, y) { const r = document.createElement('div'); r.className = 'dm-ripple'; r.style.left = x + 'px'; r.style.top = y + 'px'; root.appendChild(r); setTimeout(() => r.remove(), 700); },
    caption(html) { const c = document.getElementById('dm-cap'); if (!html) { c.classList.remove('on'); return; }
      if (c.classList.contains('on')) { c.classList.remove('on'); setTimeout(() => { c.innerHTML = html; c.classList.add('on'); }, 300); }
      else { c.innerHTML = html; c.classList.add('on'); } },
    card(html) { const k = document.getElementById('dm-card'); if (!html) { k.classList.remove('on'); return; }
      this.move(-80, -80);
      k.innerHTML = '<div class="in">' + html + '</div>'; k.classList.add('on'); },
    zoom(sel, s) { const m = document.querySelector('main'); const el = document.querySelector(sel);
      if (!m) return; if (!el || !s || s === 1) { m.style.transform = ''; return; }
      const mr = m.getBoundingClientRect(), er = el.getBoundingClientRect();
      m.style.transformOrigin = ((er.left + er.width / 2) - mr.left) + 'px ' + ((er.top + er.height / 2) - mr.top) + 'px';
      m.style.transform = 'scale(' + s + ')'; },
    scroll(y, ms) { return new Promise((res) => { const y0 = scrollY, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        scrollTo(0, y0 + (y - y0) * e); if (k < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); }); },
  };
})();
"""

LOGO = '<svg viewBox="0 0 32 32"><circle cx="13" cy="13" r="9" fill="none" stroke="#7cf0b4" stroke-width="3.2"/><path d="M20 20l8 8" stroke="#7cf0b4" stroke-width="3.6" stroke-linecap="round"/></svg>'


class Recorder:
    """Captures Chrome's screencast frames with timestamps, then rebuilds a constant-FPS video."""

    def __init__(self, page, tmp):
        self.page, self.tmp, self.frames, self.cdp = page, tmp, [], None

    async def start(self):
        self.cdp = await self.page.context.new_cdp_session(self.page)
        self.cdp.on("Page.screencastFrame", lambda p: asyncio.ensure_future(self._frame(p)))
        await self.cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 88, "maxWidth": int(W * SCALE), "maxHeight": int(H * SCALE), "everyNthFrame": 1})
        self.t_start = time.time()

    async def _frame(self, p):
        path = os.path.join(self.tmp, f"f{len(self.frames):06d}.jpg")
        with open(path, "wb") as f:
            f.write(base64.b64decode(p["data"]))
        self.frames.append((p["metadata"].get("timestamp", time.time()), path))
        try:
            await self.cdp.send("Page.screencastFrameAck", {"sessionId": p["sessionId"]})
        except Exception:
            pass

    async def stop(self):
        await asyncio.sleep(0.3)
        self.t_end = time.time()
        await self.cdp.send("Page.stopScreencast")

    def encode(self, out):
        if not self.frames:
            sys.exit("No frames were captured.")
        frames = sorted(self.frames)
        t0, t_end = frames[0][0], max(self.t_end, frames[-1][0] + 0.5)
        n = int((t_end - t0) * FPS)
        print(f"Encoding {n / FPS:.1f}s of video ({len(frames)} unique frames)...")
        cmd = [FFMPEG, "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "-",
               "-vf", f"scale={int(W * SCALE)}:{int(H * SCALE)}:flags=lanczos,format=yuv420p",
               "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-movflags", "+faststart", out]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        j, cache_path, cache = 0, None, b""
        for i in range(n):
            t = t0 + i / FPS
            while j + 1 < len(frames) and frames[j + 1][0] <= t:
                j += 1
            if frames[j][1] != cache_path:
                cache_path = frames[j][1]
                with open(cache_path, "rb") as f:
                    cache = f.read()
            proc.stdin.write(cache)
        proc.stdin.close()
        proc.wait()
        return n / FPS


class Demo:
    def __init__(self, page):
        self.page = page

    async def js(self, code, *args):
        return await self.page.evaluate(code, *args)

    async def wait(self, s):
        await asyncio.sleep(s)

    async def caption(self, html, hold=0):
        await self.js("h => __demo.caption(h)", html)
        if hold:
            await self.wait(hold)

    async def card(self, html, hold):
        await self.js("h => __demo.card(h)", html)
        await self.wait(hold)

    async def hide_card(self):
        await self.js("() => __demo.card('')")
        await self.wait(0.6)

    async def cursor_to(self, selector, dx=0.5, dy=0.5):
        loc = self.page.locator(selector).first
        await loc.scroll_into_view_if_needed()
        box = await loc.bounding_box()
        x, y = box["x"] + box["width"] * dx, box["y"] + box["height"] * dy
        await self.js("([x, y]) => __demo.move(x, y)", [x, y])
        await self.wait(0.75)
        return x, y

    async def click(self, selector, dx=0.5, dy=0.5):
        x, y = await self.cursor_to(selector, dx, dy)
        await self.js("([x, y]) => __demo.ripple(x, y)", [x, y])
        await self.wait(0.15)
        await self.page.locator(selector).first.click()
        await self.wait(0.35)

    async def type(self, selector, text, delay=45):
        await self.click(selector, 0.12, 0.3)
        await self.page.keyboard.type(text, delay=delay)

    async def choose_example(self, label):
        await self.click("#examples")
        await self.page.select_option("#examples", label=label)
        await self.wait(0.8)

    async def zoom(self, selector=None, s=1.0, hold=0):
        await self.js("([sel, s]) => __demo.zoom(sel, s)", [selector, s])
        await self.wait(1.0 + hold)

    async def scroll_to(self, selector=None, y=None, ms=1200, offset=90):
        if selector:
            y = await self.js("([sel, off]) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect().top + scrollY - off : scrollY; }", [selector, offset])
        await self.js("([y, ms]) => __demo.scroll(y, ms)", [y, ms])

    async def clear(self):
        await self.click("#clear")
        await self.scroll_to(y=0, ms=700)
        await self.wait(0.3)


async def run(args):
    tmp = tempfile.mkdtemp(prefix="phishlens_rec_")
    eml_path = os.path.join(tmp, "phishing-email.eml")
    with open(eml_path, "w", encoding="utf-8") as f:
        f.write(DEMO_EML)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not args.show)
        ctx = await browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=SCALE, color_scheme="light")
        await ctx.add_init_script(OVERLAY_JS)
        if args.no_preview:
            await ctx.add_init_script("window.PHISHLENS_NO_AUTO_PREVIEW = true;")
        page = await ctx.new_page()
        await page.goto(args.site, wait_until="networkidle")
        d = Demo(page)
        rec = Recorder(page, tmp)

        # ---------- Intro ----------
        await d.js("() => { document.getElementById('dm-card').style.transition = 'none'; __demo.card(' '); }")
        await d.wait(0.3)
        await rec.start()
        await d.wait(0.4)
        await d.js("() => { document.getElementById('dm-card').style.transition = ''; }")
        await d.card(f'<h1>{LOGO} PhishLens</h1><p>See through phishing.</p>', 3.4)
        await d.card('<h2>Phishing is one of the most common ways<br>accounts get <span class="red">stolen</span>.</h2>'
                     '<p>Most checkers give you a score. <span class="acc">PhishLens tells you why.</span></p>', 4.5)
        await d.hide_card()
        await d.caption("Paste an email, SMS or link. <b>Your message never leaves your device.</b>", 3.2)

        # ---------- Scene 1: fake PayPal email ----------
        await d.caption("Example: an “account suspended” email from PayPal…")
        await d.choose_example("PayPal account locked")
        await d.wait(0.6)
        await d.scroll_to("#result", ms=1100, offset=24)
        await d.wait(1.2)
        await d.zoom(".verdict", 1.35, 1.6)
        await d.caption("<b>Likely phishing</b>, risk 100 out of 100.", 1.8)
        await d.zoom(None, 1)
        await d.caption("Every red flag, explained in plain words.")
        await d.scroll_to(".why", ms=1300, offset=60)
        await d.wait(1.0)
        await d.cursor_to(".why li:nth-child(2)", 0.3, 0.3)
        await d.wait(1.0)
        await d.cursor_to(".why li:nth-child(4)", 0.3, 0.3)
        await d.wait(1.2)
        await d.scroll_to(".todo", ms=1300, offset=140)
        await d.caption("…and exactly <b>what to do next</b>.", 3.0)
        await d.scroll_to("#result details", ms=1000, offset=110)
        await d.wait(0.6)
        await d.caption("The link <b>says</b> paypal.com. The bold part shows who <b>really</b> owns it.")
        await d.zoom("#result details .lk", 1.35, 3.2)
        await d.zoom(None, 1)
        await d.click("#result details:nth-of-type(2) summary")
        await d.caption("Suspicious phrases are marked right in the message.")
        await d.scroll_to("#result details:nth-of-type(2)", ms=1000, offset=110)
        await d.wait(2.6)
        await d.click("#copy")
        await d.caption("One click copies a report to send to a friend or your IT team.", 2.4)
        await d.clear()

        # ---------- Scene 2: homograph link ----------
        await d.caption("Now a link. Look closely: can you spot the trick?")
        await d.type("#input", "https://аpple.com/id/signin", delay=70)
        await d.wait(0.6)
        await d.click("#go")
        await d.wait(0.8)
        await d.scroll_to("#result", ms=1000, offset=24)
        await d.caption("That “а” is <b>Cyrillic</b>. PhishLens decodes the real address: xn--pple-43d.com", 1.0)
        await d.scroll_to("#result details", ms=1000, offset=110)
        await d.zoom("#result details .lk", 1.4, 3.0)
        await d.zoom(None, 1)

        # ---------- Scene 3: live preview ----------
        if not args.no_preview:
            await d.clear()
            await d.caption("Want to see where a link leads? <b>Live preview.</b>")
            await d.type("#input", args.preview_url, delay=40)
            await d.click("#go")
            await d.scroll_to("#result details", ms=1000, offset=110)
            await d.caption("The page is opened in a <b>remote sandbox</b>, never on your computer.")
            try:
                await page.wait_for_selector(".pv img, .pv-msg", timeout=40000)
                await page.wait_for_function("() => { const i = document.querySelector('.pv img'); return !i || i.complete; }", timeout=20000)
            except Exception:
                pass
            await d.scroll_to(".pv", ms=1000, offset=80)
            await d.wait(0.6)
            await d.zoom(".pv", 1.12, 2.6)
            await d.zoom(None, 1)
            await d.caption("You get a screenshot, the final address after redirects, and a verdict on it.", 2.6)

        # ---------- Scene 4: real .eml file ----------
        await d.clear()
        await d.caption("Got a suspicious email? Open the <b>.eml file</b> directly.")
        x, y = await d.cursor_to("label.btn")
        await d.js("([x, y]) => __demo.ripple(x, y)", [x, y])
        await page.set_input_files("#file", eml_path)
        await d.wait(0.9)
        await d.scroll_to("#result", ms=1000, offset=24)
        await d.caption("Encoded, in Russian, fake Kaspi sender: <b>decoded and caught.</b>", 2.2)
        await d.scroll_to(".why", ms=1200, offset=60)
        await d.wait(2.4)

        # ---------- Scene 5: Russian phone scam + form email ----------
        await d.clear()
        await d.caption("Fake “bank security” SMS: call this number and read the code.")
        await d.choose_example("Звонок из «службы безопасности» (SMS)")
        await d.scroll_to("#result", ms=1000, offset=24)
        await d.zoom(".why", 1.18, 2.8)
        await d.zoom(None, 1)
        await d.clear()
        await d.caption("A form with a password box <b>inside the email</b>? Caught too.")
        await d.choose_example('eGov "benefit payment" with a form')
        await d.scroll_to(".why", ms=1000, offset=60)
        await d.wait(2.8)

        # ---------- Scene 6: real message ----------
        await d.clear()
        await d.caption("And real messages stay clean.")
        await d.choose_example("Kaspi login code")
        await d.scroll_to("#result", ms=900, offset=24)
        await d.zoom(".verdict", 1.3, 2.2)
        await d.zoom(None, 1)

        # ---------- Scene 7: quiz ----------
        await d.scroll_to(y=0, ms=700)
        await d.caption("<b>Spot the Phish</b>: train your eye with real-world examples.")
        await d.click('nav a[data-view="quiz"]')
        await d.wait(1.2)
        for _ in range(2):
            title = await page.locator("#quiz h3").inner_text()
            is_phish = await d.js("t => (window.PHISHLENS_SAMPLES.find(s => s.title === t) || {phish: true}).phish", title)
            await d.wait(1.6)
            await d.click(f'#quiz [data-a="{1 if is_phish else 0}"]')
            await d.wait(0.4)
            await d.scroll_to("#ans", ms=800, offset=200)
            await d.wait(2.6)
            await d.click("#next")
            await d.scroll_to(y=0, ms=600)
            await d.wait(0.5)

        # ---------- Scene 8: how it works ----------
        await d.caption("No AI black box. <b>No server. No API keys.</b> Open source.")
        await d.click('nav a[data-view="about"]')
        await d.wait(1.0)
        await d.scroll_to(".about", ms=1400, offset=40)
        await d.wait(2.6)
        await d.caption("")

        # ---------- Outro ----------
        await d.card(f'<h1>{LOGO} PhishLens</h1><p class="acc">phishlens-ruby.vercel.app</p>'
                     '<p>github.com/versex-arch/PhishLens</p><p style="margin-top:26px;font-size:20px">Built for SourceHacks V1</p>', 5.0)
        await rec.stop()
        await browser.close()

    dur = rec.encode(args.out)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"Done: {args.out} ({dur:.0f} s)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Record the PhishLens demo video.")
    ap.add_argument("--site", default="https://phishlens-ruby.vercel.app")
    ap.add_argument("--out", default="PhishLens_demo.mp4")
    ap.add_argument("--preview-url", default="http://github.com/versex-arch/PhishLens")
    ap.add_argument("--no-preview", action="store_true", help="skip the live preview scene")
    ap.add_argument("--show", action="store_true", help="show the browser window while recording")
    asyncio.run(run(ap.parse_args()))
