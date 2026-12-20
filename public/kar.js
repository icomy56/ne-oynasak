// Ne Oynasak? kış efekti
// Her yıl 1 Aralık - 31 Ocak arasında: ekrana kar yağar, düğmelerin üstünde kar birikir,
// fare üstüne gelince (telefonda dokununca) kar dökülür ve yavaş yavaş yeniden birikir.
// Başka zaman denemek için adresin sonuna ?kar=1 ekle.
(() => {
  const ay = new Date().getMonth(); // 0 = Ocak, 11 = Aralık
  const zorla = /[?&]kar=1/.test(location.search);
  if (!(ay === 11 || ay === 0 || zorla)) return;

  const AZ_HAREKET = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BIRIKME_MS = 18000;         // boş bir düğmenin tamamen karla kaplanma süresi
  const YENIDEN_BASLA_MS = 2500;    // döküldükten sonra yeniden birikmeye başlama
  const HEDEF = "button:not(.kar-dugme), .chip, .srch";

  let kapali = false;
  try { kapali = localStorage.getItem("kar-kapali") === "1"; } catch (e) {}

  // ---------- Stil ----------
  const stil = document.createElement("style");
  stil.textContent = `
.kar-tuval{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40}
.kar-sapka{position:absolute;left:-3px;right:-3px;top:-10px;height:14px;pointer-events:none;z-index:2;
  transform-origin:50% 100%;transform:scaleY(0);filter:drop-shadow(0 1px 1.5px rgba(30,60,120,.35))}
.kar-sapka svg{display:block;width:100%!important;height:100%!important;overflow:visible;margin:0!important}
.kar-tane{position:fixed;border-radius:50%;background:#fff;pointer-events:none;z-index:41;
  box-shadow:0 0 0 .5px rgba(120,150,200,.5)}
.kar-dugme{position:fixed;left:12px;bottom:12px;z-index:42;width:44px;height:44px;border-radius:50%;
  border:1px solid rgba(255,255,255,.35);background:rgba(0,40,120,.55);color:#fff;font-size:20px;line-height:1;
  cursor:pointer;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.kar-dugme:hover{background:rgba(0,40,120,.8)}
.kar-dugme[aria-pressed=true]{opacity:.55}
html.kar-kapali .kar-tuval,html.kar-kapali .kar-sapka{display:none}
`;
  document.head.appendChild(stil);
  if (kapali) document.documentElement.classList.add("kar-kapali");

  // ---------- Yağan kar ----------
  let tuval, ctx, taneler = [], W = 0, H = 0, dpr = 1, calisiyor = false;
  function tuvalKur() {
    tuval = document.createElement("canvas");
    tuval.className = "kar-tuval";
    tuval.setAttribute("aria-hidden", "true");
    document.body.appendChild(tuval);
    ctx = tuval.getContext("2d");
    boyutla();
    addEventListener("resize", boyutla);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) baslat(); });
    baslat();
  }
  function boyutla() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    tuval.width = W * dpr; tuval.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const adet = Math.round(Math.min(140, Math.max(40, (W * H) / 11000)));
    while (taneler.length < adet) taneler.push(yeniTane(true));
    taneler.length = adet;
  }
  function yeniTane(herYerde) {
    const r = 1 + Math.random() * 2.6;
    return {
      x: Math.random() * W, y: herYerde ? Math.random() * H : -10,
      r, hiz: 0.35 + r * 0.32 + Math.random() * 0.3,
      salinim: Math.random() * Math.PI * 2, genlik: 0.3 + Math.random() * 0.7,
      a: 0.55 + Math.random() * 0.45,
    };
  }
  let onceki = 0;
  function kare(t) {
    if (document.hidden || kapali) { calisiyor = false; return; }
    const dt = Math.min(3, onceki ? (t - onceki) / 16.7 : 1);
    onceki = t;
    ctx.clearRect(0, 0, W, H);
    for (const k of taneler) {
      k.salinim += 0.012 * dt;
      k.y += k.hiz * dt;
      k.x += (Math.sin(k.salinim) * k.genlik + 0.15) * dt;
      if (k.y > H + 6 || k.x > W + 6 || k.x < -6) Object.assign(k, yeniTane(false), { x: Math.random() * W });
      ctx.beginPath();
      ctx.arc(k.x, k.y, k.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${k.a})`;
      ctx.fill();
      if (k.r > 1.6) { ctx.lineWidth = 0.6; ctx.strokeStyle = "rgba(110,140,190,.35)"; ctx.stroke(); }
    }
    requestAnimationFrame(kare);
  }
  function baslat() {
    if (calisiyor || kapali || AZ_HAREKET || !tuval) return;
    calisiyor = true; onceki = 0;
    requestAnimationFrame(kare);
  }

  // ---------- Düğmelerin üstündeki kar ----------
  function sapkaCiz(w) {
    // Yan yana öbek öbek, yuvarlak kar yığınları (altı düğmenin kenarına oturur)
    const h = 14, taban = 12;
    let sekil = `<rect x="2" y="${taban - 4}" width="${w - 4}" height="4" rx="2"/>`;
    let x = 2 + Math.random() * 4;
    while (x < w - 4) {
      const rx = 6 + Math.random() * 8;
      const ry = 3.5 + Math.random() * 3.5;
      const cx = Math.min(w - rx * 0.6, x + rx * 0.8);
      sekil += `<ellipse cx="${cx.toFixed(1)}" cy="${(taban - ry * 0.55).toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}"/>`;
      x = cx + rx * (0.5 + Math.random() * 0.6);
    }
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><g fill="#fff">${sekil}</g></svg>`;
  }

  const izleyici = new ResizeObserver((girdiler) => {
    for (const g of girdiler) {
      const s = g.target._karSapka;
      if (!s) continue;
      const w = Math.round(g.target.offsetWidth + 6);
      if (w > 0 && Math.abs(w - (s._w || 0)) > 4) { s._w = w; s.innerHTML = sapkaCiz(w); }
    }
  });

  function birik(s, baslangic) {
    // baslangic: 0..1 arası mevcut kar miktarı
    s.style.transition = "none";
    s.style.opacity = "1";
    s.style.transform = `scaleY(${baslangic})`;
    s._basla = performance.now() - baslangic * BIRIKME_MS;
    if (AZ_HAREKET) { s.style.transform = "scaleY(1)"; return; }
    void s.offsetWidth;
    s.style.transition = `transform ${Math.round((1 - baslangic) * BIRIKME_MS)}ms linear`;
    s.style.transform = "scaleY(1)";
  }
  function miktar(s) {
    if (AZ_HAREKET) return 1;
    return Math.min(1, Math.max(0, (performance.now() - (s._basla || 0)) / BIRIKME_MS));
  }

  function dok(el) {
    const s = el._karSapka;
    if (!s || kapali || AZ_HAREKET || s._dokuluyor) return;
    const m = miktar(s);
    if (m < 0.15) return;
    s._dokuluyor = true;
    const r = el.getBoundingClientRect();
    // şapkanın kendisi aşağı kayıp kaybolur
    s.style.transition = "transform .35s ease-in, opacity .35s ease-in";
    s.style.transform = `translateY(10px) scaleY(${m * 0.6})`;
    s.style.opacity = "0";
    // küçük kar taneleri düşer
    const adet = Math.round(6 + m * Math.min(26, r.width / 6));
    for (let i = 0; i < adet; i++) {
      const t = document.createElement("div");
      t.className = "kar-tane";
      const boy = 2.5 + Math.random() * 4.5;
      t.style.width = t.style.height = boy + "px";
      t.style.left = r.left + Math.random() * r.width + "px";
      t.style.top = r.top - 6 + Math.random() * 6 + "px";
      document.body.appendChild(t);
      const dx = (Math.random() - 0.5) * 40, dy = 40 + Math.random() * 90;
      t.animate(
        [{ transform: "translate(0,0)", opacity: 1 },
         { transform: `translate(${dx}px,${dy}px)`, opacity: 0 }],
        { duration: 650 + Math.random() * 600, easing: "cubic-bezier(.45,0,.9,.6)", delay: Math.random() * 120 }
      ).onfinish = () => t.remove();
    }
    setTimeout(() => { s._dokuluyor = false; birik(s, 0); }, YENIDEN_BASLA_MS);
  }

  function sapkaTak(el) {
    if (el._karSapka || el.closest(".kar-dugme")) return;
    if (el.offsetWidth < 30 || el.offsetHeight < 16) return;
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    const s = document.createElement("span");
    s.className = "kar-sapka";
    s._w = Math.round(el.offsetWidth + 6);
    s.innerHTML = sapkaCiz(s._w);
    el.appendChild(s);
    el._karSapka = s;
    izleyici.observe(el);
    // sayfa açılırken düğmeler hafif karlı başlasın, sonra birikmeye devam etsin
    setTimeout(() => birik(s, 0.25 + Math.random() * 0.25), Math.random() * 1500);
    el.addEventListener("mouseenter", () => dok(el));
    el.addEventListener("touchstart", () => dok(el), { passive: true });
    el.addEventListener("focus", () => dok(el));
  }
  function tara(kok) {
    if (kok.nodeType !== 1) return;
    if (kok.matches && kok.matches(HEDEF)) sapkaTak(kok);
    kok.querySelectorAll && kok.querySelectorAll(HEDEF).forEach(sapkaTak);
  }

  // ---------- Aç / kapat düğmesi ----------
  function dugmeKur() {
    const b = document.createElement("button");
    b.className = "kar-dugme";
    b.type = "button";
    const yaz = () => {
      b.setAttribute("aria-pressed", String(kapali));
      b.title = kapali ? "Kar yağışını aç" : "Kar yağışını kapat";
      b.setAttribute("aria-label", b.title);
      b.textContent = "❄";
    };
    yaz();
    b.addEventListener("click", () => {
      kapali = !kapali;
      try { localStorage.setItem("kar-kapali", kapali ? "1" : "0"); } catch (e) {}
      document.documentElement.classList.toggle("kar-kapali", kapali);
      yaz();
      if (!kapali) baslat();
    });
    document.body.appendChild(b);
  }

  function kur() {
    if (!AZ_HAREKET) tuvalKur();
    tara(document.body);
    new MutationObserver((ds) => ds.forEach((d) => d.addedNodes.forEach(tara)))
      .observe(document.body, { childList: true, subtree: true });
    dugmeKur();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", kur);
  else kur();
})();
