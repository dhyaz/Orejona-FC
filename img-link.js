/* Orejona FC · enlaces de imágenes
   - Pegar un enlace (BasePic, ImgBB, Imgur o cualquier enlace directo) y mostrar la imagen.
   - Exportar la imagen generada a un enlace (tmpfiles.org sin cuenta, o ImgBB permanente con tu API key gratis).
   Sin dependencias. Lo usan index.html y plantilla-11.html. */
window.OrejonaLinks = (() => {
  "use strict";

  const PROXY = (u) => "https://wsrv.nl/?url=" + encodeURIComponent(u); // puente con CORS para poder usar la imagen en el PNG
  const IMG_EXT = /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i;

  const looksLikeUrl = (t) =>
    /^https?:\/\/\S+$/i.test(t) || /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S+$/i.test(t);

  /* El enlace corto de BasePic (basepic.com/ID) es una página; el directo es basepic.com/ID.png */
  function normalize(raw) {
    let u = String(raw || "").trim().replace(/^<|>$/g, "");
    if (!u) throw new Error("Pega un enlace primero.");
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    let x;
    try { x = new URL(u); } catch (e) { throw new Error("Ese enlace no es válido."); }
    const h = x.hostname.replace(/^www\./, "").toLowerCase();
    if (h === "basepic.com" && !IMG_EXT.test(x.pathname)) {
      const m = x.pathname.match(/^\/([A-Za-z0-9_-]{5,12})\/?$/);
      if (m) return "https://basepic.com/" + m[1] + ".png";
    }
    if (h === "imgur.com") {
      const m = x.pathname.match(/^\/([A-Za-z0-9]{5,8})\/?$/);
      if (m) return "https://i.imgur.com/" + m[1] + ".png";
    }
    return x.href;
  }

  const tryLoad = (src) =>
    new Promise((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = "anonymous"; // sin esto el lienzo queda "contaminado" y no se puede exportar el PNG
      i.decoding = "async";
      const t = setTimeout(() => reject(new Error("tiempo")), 20000);
      i.onload = () => { clearTimeout(t); i.naturalWidth ? resolve(i) : reject(new Error("vacía")); };
      i.onerror = () => { clearTimeout(t); reject(new Error("error")); };
      i.src = src;
    });

  /* 1) directo (si el sitio permite CORS)  2) por el puente wsrv.nl (BasePic no envía CORS) */
  async function loadImage(raw) {
    const url = normalize(raw);
    try { return { img: await tryLoad(url), via: "directo", url }; } catch (e) { /* sigue */ }
    try { return { img: await tryLoad(PROXY(url)), via: "puente", url }; } catch (e) { /* sigue */ }
    throw new Error("No se pudo cargar esa imagen. Usa el enlace corto de BasePic (basepic.com/xxxx) o un enlace directo que termine en .png o .jpg.");
  }

  /* ───────────── exportar a enlace ───────────── */
  const CFG_KEY = "orejona.imgHost.v1";
  const cfgGet = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY) || "{}"); } catch (e) { return {}; } };
  const cfgSet = (c) => { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) { /* modo privado */ } };

  async function upload(blob, name, c) {
    const fd = new FormData();
    if (c.host === "imgbb") {
      if (!c.key) throw new Error("Pega tu API key de ImgBB (es gratis).");
      fd.append("image", blob, name);
      const r = await fetch("https://api.imgbb.com/1/upload?key=" + encodeURIComponent(c.key), { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error((j.error && j.error.message) || "ImgBB rechazó la subida.");
      return { page: j.data.url_viewer || j.data.url, direct: j.data.url, note: "Enlace permanente." };
    }
    fd.append("file", blob, name);
    const r = await fetch("https://tmpfiles.org/api/v1/upload", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.status !== "success") throw new Error("tmpfiles.org rechazó la subida. Inténtalo de nuevo.");
    const u = String(j.data.url).replace(/^http:/, "https:");
    return { page: u, direct: u.replace("tmpfiles.org/", "tmpfiles.org/dl/"), note: "Enlace temporal: se borra solo en 1 hora." };
  }

  /* ───────────── ventana (modal) ───────────── */
  const CSS = `
.olk{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:16px;background:rgba(3,3,2,.64);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;pointer-events:none;transition:opacity .18s ease}
.olk.open{opacity:1;pointer-events:auto}
.olk-card{position:relative;width:min(470px,100%);max-height:calc(100vh - 32px);overflow:auto;border:1px solid var(--line-strong,rgba(241,228,189,.28));border-radius:16px;background:linear-gradient(180deg,rgba(26,24,17,.98),rgba(11,10,8,.98));box-shadow:0 30px 80px rgba(0,0,0,.7);padding:20px;color:var(--ivory,#f1e4bd);font-family:var(--ui,Manrope,"Segoe UI",sans-serif);transform:translateY(10px) scale(.98);transition:transform .22s cubic-bezier(.2,.8,.2,1)}
.olk.open .olk-card{transform:none}
.olk-card h3{margin:0 30px 6px 0;font-size:15px;font-weight:700}
.olk-x{position:absolute;top:10px;right:10px;width:32px;height:32px;border:0;border-radius:9px;background:transparent;color:var(--ivory-dim,rgba(241,228,189,.6));font-size:22px;line-height:1;cursor:pointer}
.olk-x:hover{background:rgba(241,228,189,.08);color:var(--ivory,#f1e4bd)}
.olk-hint,.olk-note{margin:0 0 14px;font-size:11.5px;line-height:1.5;color:var(--ivory-dim,rgba(241,228,189,.6))}
.olk-note{margin:10px 0 0;font-size:10.5px}
.olk-note a,.olk-hint a{color:var(--ivory-soft,#e2d0a4)}
.olk-lbl{display:block;margin:0 0 6px;font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--ivory-dim,rgba(241,228,189,.6))}
.olk-row{display:flex;gap:8px;margin-bottom:12px}
.olk-row input,.olk-row select{flex:1;min-width:0;height:42px;padding:0 12px;border:1px solid var(--line,rgba(241,228,189,.13));border-radius:10px;background:rgba(255,255,255,.03);color:inherit;font:inherit;font-size:13px;outline:none;transition:border-color .18s,box-shadow .18s}
.olk-row select{appearance:none;-webkit-appearance:none;cursor:pointer;padding-right:38px;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23e2d0a4' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='m6 9 6 6 6-6'/></svg>");background-repeat:no-repeat;background-position:right 14px center;background-size:13px}
.olk-row select option{background:#12110d;color:#f1e4bd}
.olk-row input:focus,.olk-row select:focus{border-color:rgba(241,228,189,.5);box-shadow:0 0 0 3px rgba(241,228,189,.07)}
.olk-btn{height:42px;padding:0 16px;border:1px solid var(--line-strong,rgba(241,228,189,.28));border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;transition:background .18s,border-color .18s,transform .12s}
.olk-btn:hover{background:rgba(241,228,189,.07);border-color:rgba(241,228,189,.42)}
.olk-btn:active{transform:translateY(1px)}
.olk-btn[disabled]{opacity:.55;pointer-events:none}
.olk-btn.gold{background:linear-gradient(180deg,#f7eccb,#ead8a8);border-color:rgba(255,248,224,.8);color:#14120c}
.olk-msg{min-height:16px;margin:0;font-size:11.5px;color:#ffb4a8}
.olk-msg.ok{color:var(--ivory-soft,#e2d0a4)}
@media(max-width:480px){.olk-card{padding:16px}.olk-row{flex-wrap:wrap}.olk-row .olk-btn{flex:1 1 100%}}
@media(prefers-reduced-motion:reduce){.olk,.olk-card{transition:none}}`;

  let modal, titleEl, hintEl, bodyEl;
  function ensure() {
    if (modal) return;
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    modal = document.createElement("div");
    modal.className = "olk";
    modal.innerHTML =
      '<div class="olk-card" role="dialog" aria-modal="true" aria-labelledby="olkT"><button type="button" class="olk-x" aria-label="Cerrar">×</button><h3 id="olkT"></h3><p class="olk-hint"></p><div class="olk-body"></div></div>';
    document.body.appendChild(modal);
    titleEl = modal.querySelector("h3");
    hintEl = modal.querySelector(".olk-hint");
    bodyEl = modal.querySelector(".olk-body");
    modal.querySelector(".olk-x").addEventListener("click", close);
    modal.addEventListener("pointerdown", (e) => { if (e.target === modal) close(); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && modal.classList.contains("open")) close(); });
  }
  function open(title, hint, html) {
    ensure();
    titleEl.textContent = title;
    hintEl.innerHTML = hint;
    bodyEl.innerHTML = html;
    modal.classList.add("open");
    return bodyEl;
  }
  function close() { if (modal) modal.classList.remove("open"); }

  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (_) { /* nada */ }
      ta.remove();
    }
    if (btn) { const o = btn.textContent; btn.textContent = "¡Copiado!"; setTimeout(() => (btn.textContent = o), 1400); }
  }

  /* Pegar enlace de imagen → onImage(img) */
  function openPhoto(onImage) {
    const b = open(
      "Imagen por enlace",
      'Pega el enlace de tu imagen y se muestra al instante. Sirve el enlace corto de <b>BasePic</b> (basepic.com/xxxxxxxx), ImgBB, Imgur o cualquier enlace directo .png/.jpg.',
      '<div class="olk-row"><input id="olkUrl" type="url" inputmode="url" placeholder="https://basepic.com/xxxxxxxx" autocomplete="off" spellcheck="false"><button class="olk-btn gold" id="olkGo" type="button">Mostrar</button></div><p class="olk-msg" id="olkMsg"></p>'
    );
    const inp = b.querySelector("#olkUrl"), go = b.querySelector("#olkGo"), msg = b.querySelector("#olkMsg");
    const run = async () => {
      go.disabled = true; msg.className = "olk-msg ok"; msg.textContent = "Cargando…";
      try {
        const r = await loadImage(inp.value);
        await onImage(r.img, r);
        close();
      } catch (e) { msg.className = "olk-msg"; msg.textContent = e.message || "No se pudo cargar la imagen."; }
      finally { go.disabled = false; }
    };
    go.addEventListener("click", run);
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
    inp.addEventListener("paste", () => setTimeout(() => { if (looksLikeUrl(inp.value.trim())) run(); }, 30));
    setTimeout(() => inp.focus(), 80);
  }

  /* Exportar a enlace: getBlob() → { blob, name } */
  function openExport(getBlob) {
    const c = cfgGet();
    const b = open(
      "Exportar a enlace",
      "Genera la imagen y la sube para darte un enlace que puedes compartir o pegar en cualquier plantilla.",
      '<label class="olk-lbl" for="olkHost">Servicio</label>' +
      '<div class="olk-row"><select id="olkHost"><option value="tmpfiles">tmpfiles.org · sin cuenta · dura 1 hora</option><option value="imgbb">ImgBB · permanente · API key gratis</option></select></div>' +
      '<div id="olkKeyBox" hidden><label class="olk-lbl" for="olkKey">API key de ImgBB</label><div class="olk-row"><input id="olkKey" type="password" placeholder="Pega tu API key" autocomplete="off" spellcheck="false"></div>' +
      '<p class="olk-note" style="margin:-4px 0 12px">Consíguela gratis en <a href="https://api.imgbb.com/" target="_blank" rel="noopener">api.imgbb.com</a>. Se guarda solo en este navegador.</p></div>' +
      '<div class="olk-row"><button class="olk-btn gold" id="olkGo" type="button">Generar enlace</button></div>' +
      '<div id="olkOut" hidden>' +
      '<label class="olk-lbl" for="olkL1">Enlace para compartir</label><div class="olk-row"><input id="olkL1" readonly><button class="olk-btn" id="olkC1" type="button">Copiar</button><a class="olk-btn" id="olkO1" target="_blank" rel="noopener">Abrir</a></div>' +
      '<label class="olk-lbl" for="olkL2">Enlace directo de la imagen</label><div class="olk-row"><input id="olkL2" readonly><button class="olk-btn" id="olkC2" type="button">Copiar</button></div></div>' +
      '<p class="olk-msg" id="olkMsg"></p>' +
      '<p class="olk-note">BasePic no permite subir desde el navegador (su servidor no admite CORS), pero sí puedes pegar sus enlaces como imagen.</p>'
    );
    const host = b.querySelector("#olkHost"), keyBox = b.querySelector("#olkKeyBox"), key = b.querySelector("#olkKey");
    const go = b.querySelector("#olkGo"), msg = b.querySelector("#olkMsg"), out = b.querySelector("#olkOut");
    host.value = c.host === "imgbb" ? "imgbb" : "tmpfiles";
    key.value = c.key || "";
    const sync = () => { keyBox.hidden = host.value !== "imgbb"; };
    sync();
    host.addEventListener("change", sync);
    go.addEventListener("click", async () => {
      const cfg = { host: host.value, key: key.value.trim() };
      cfgSet(cfg);
      go.disabled = true; out.hidden = true; msg.className = "olk-msg ok"; msg.textContent = "Generando la imagen…";
      try {
        const res = await getBlob();
        if (!res || !res.blob) throw new Error("No se pudo generar la imagen.");
        msg.textContent = "Subiendo…";
        const r = await upload(res.blob, res.name || "orejona.png", cfg);
        b.querySelector("#olkL1").value = r.page;
        b.querySelector("#olkL2").value = r.direct;
        b.querySelector("#olkO1").href = r.page;
        out.hidden = false;
        msg.className = "olk-msg ok"; msg.textContent = "Listo. " + r.note;
      } catch (e) { msg.className = "olk-msg"; msg.textContent = e.message || "No se pudo subir la imagen."; }
      finally { go.disabled = false; }
    });
    b.querySelector("#olkC1").addEventListener("click", (e) => copyText(b.querySelector("#olkL1").value, e.currentTarget));
    b.querySelector("#olkC2").addEventListener("click", (e) => copyText(b.querySelector("#olkL2").value, e.currentTarget));
  }

  return { loadImage, openPhoto, openExport, looksLikeUrl, normalize };
})();
