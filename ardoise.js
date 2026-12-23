// Page de l'hôte : lit l'ardoise dans la partie du lien après « # » (jamais envoyée au serveur).
// Format produit par ios/Sources/Core/Ardoise.swift. Le lien peut être fabriqué par n'importe qui :
// tout est vérifié ici et affiché comme du texte, jamais comme du HTML.

const num = (v, max) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
const text = (v) => typeof v === "string" && v.length <= 80;

/** Ardoise contenue dans le lien, ou null si elle est absente, coupée ou invalide. */
export function decode(hash) {
  try {
    const code = hash.replace(/^#/, "").replace(/-/g, "+").replace(/_/g, "/");
    if (!code || code.length > 20000) return null;
    const bytes = Uint8Array.from(atob(code), (c) => c.charCodeAt(0));
    const a = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    const lines = Array.isArray(a.r) && a.r.length <= 60 && a.r.every((l) =>
      l && /^\d{4}-\d{2}-\d{2}$/.test(l.d) && !Number.isNaN(Date.parse(l.d)) &&
      (l.k == null || num(l.k, 1e6)) && (l.a == null || num(l.a, 1e6)));
    const ok = a.v === 1 && text(a.h) && text(a.s) && /^[A-Z]{3}$/.test(a.c) &&
      Number.isInteger(a.n) && num(a.n, 1e5) && a.n >= a.r.length && num(a.k, 1e7) && num(a.t, 1e7) && lines;
    return ok ? a : null;
  } catch {
    return null;
  }
}

export const money = (v, currency) =>
  v == null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency }).format(v);
export const kwh = (v) =>
  v == null ? "—" : new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v) + "\u00a0kWh";
export const day = (iso, options = { day: "numeric", month: "short", year: "numeric" }) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(iso));

/** Réponse prête à envoyer. Elle reprend le montant : l'expéditeur sait de quelle ardoise on parle. */
export function answer(kind, a) {
  const hello = a.s ? `Bonjour ${a.s}, ` : "Bonjour, ";
  const what = `les recharges (${money(a.t, a.c)})`;
  return {
    offert: `${hello}pour ${what}, c’est offert !`,
    regle: `${hello}pour ${what}, c’est déjà réglé, merci !`,
    prochaine: `${hello}pour ${what}, on verra à la prochaine.`,
  }[kind];
}

function show(a) {
  const $ = (id) => document.getElementById(id);
  $("ardoise").hidden = !a;
  $("invalid").hidden = !!a;
  $("reply").hidden = true;
  if (!a) return;

  $("intro").textContent = `Bonjour ${a.h}, voici ce que ${a.s ? `les recharges de ${a.s}` : "mes recharges"} vous ont coûté.`;
  $("total").textContent = money(a.t, a.c);
  const since = a.r.length === a.n && a.n > 0 ? ` depuis le ${day(a.r[a.r.length - 1].d)}` : "";
  $("detail").textContent = `${a.n} recharge${a.n > 1 ? "s" : ""}${since} · ${kwh(a.k)}`;
  $("lines").replaceChildren(...a.r.map((l) => {
    const li = document.createElement("li");
    for (const value of [day(l.d), kwh(l.k), money(l.a, a.c)]) {
      const span = document.createElement("span");
      span.textContent = value;
      li.append(span);
    }
    return li;
  }));
  const hidden = a.n - a.r.length;
  $("more").hidden = hidden === 0;
  $("more").textContent = `Et ${hidden} recharge${hidden > 1 ? "s" : ""} plus ancienne${hidden > 1 ? "s" : ""}, comprise${hidden > 1 ? "s" : ""} dans le total.`;

  const buttons = [...document.querySelectorAll("[data-answer]")];
  let reply = "";
  for (const b of buttons) {
    b.removeAttribute("aria-pressed");
    b.onclick = () => {
      reply = answer(b.dataset.answer, a);
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === b));
      $("reply-text").textContent = reply;
      $("status").textContent = "";
      $("reply").hidden = false;
      $("reply").scrollIntoView({ block: "nearest" });
    };
  }
  $("send").onclick = async () => {
    if (!navigator.share) {
      location.href = `sms:?&body=${encodeURIComponent(reply)}`;
      return;
    }
    try {
      await navigator.share({ text: reply });
    } catch (e) {
      if (e.name !== "AbortError") $("status").textContent = "Envoi impossible ici : copiez le texte.";
    }
  };
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(reply);
      $("status").textContent = "Texte copié.";
    } catch {
      $("status").textContent = "Copie impossible : sélectionnez le texte ci-dessus.";
    }
  };
}

if (typeof document !== "undefined") {
  const load = () => show(decode(location.hash));
  addEventListener("hashchange", load);
  load();
}
