'use strict';
/* Banques d'images de l'Atelier Couverture : Iconify et Wikimedia Commons, sans clé. Utilise les fonctions d'index.html. */
const Banques = (() => {
  const ICO = 'https://api.iconify.design', WM = 'https://commons.wikimedia.org/w/api.php', PAGE = 30;
  /* Les banques sont indexées en anglais : on traduit les mots courants. */
  const FR = Object.fromEntries(`abeille bee|agneau lamb|aigle eagle|amour love|anneau ring|ancre anchor|ange angel|anniversaire birthday|appareil-photo camera|arbre tree|arc-en-ciel rainbow|automne autumn|avion airplane|baleine whale|ballon balloon|bateau boat|bebe baby|biche deer|bougie candle|bouquet bouquet|boussole compass|cadeau gift|cadre frame|cactus cactus|cafe coffee|campagne countryside|camping camping|carte map|cascade waterfall|cerf deer|cerise cherry|chameau camel|champignon mushroom|chat cat|chateau castle|chemin path|cheval horse|chien dog|ciel sky|citron lemon|cle key|coeur heart|coccinelle ladybug|coquillage shell|coucher-de-soleil sunset|lever-de-soleil sunrise|couronne crown|cuisine cooking|cygne swan|danse dance|dauphin dolphin|desert desert|dinosaure dinosaur|dromadaire camel|eglise church|elephant elephant|enfant child|enfants children|ete summer|etoile star|etoiles stars|famille family|fantome ghost|femme woman|fete party|feu fire|feuille leaf|feuilles leaves|fleur flower|fleurs flowers|foret forest|fraise strawberry|fruit fruit|fusee rocket|gateau cake|girafe giraffe|glace ice cream|grenouille frog|hibou owl|hirondelle swallow|hiver winter|homme man|ile island|jardin garden|lac lake|lapin rabbit|licorne unicorn|lion lion|livre book|loup wolf|lune moon|maison house|mariage wedding|maroc morocco|mer sea|montagne mountain|montagnes mountains|montgolfiere hot air balloon|mosquee mosque|mouton sheep|moto motorcycle|musique music|neige snow|noel christmas|noeud ribbon|nuage cloud|nuit night|oiseau bird|oiseaux birds|olivier olive tree|ours bear|palmier palm tree|panda panda|papillon butterfly|parapluie umbrella|paris paris|paques easter|passeport passport|pays country|phare lighthouse|pieuvre octopus|plage beach|plante plant|plume feather|pluie rain|poisson fish|pomme apple|pont bridge|poule chicken|printemps spring|ramadan ramadan|raisin grapes|randonnee hiking|renard fox|requin shark|rose rose|route road|sable sand|sapin christmas tree|serpent snake|singe monkey|ski ski|soleil sun|souris mouse|sport sport|tente tent|tigre tiger|tortue turtle|tournesol sunflower|train train|vacances vacation|vache cow|vague wave|vagues waves|valise suitcase|velo bicycle|vent wind|ville city|vin wine|voilier sailboat|voiture car|volcan volcano|voyage travel|yoga yoga`.split('|').map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)]; }));
  const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').trim();
  function english(q) {
    const p = plain(q), whole = FR[p.replace(/\s+/g, '-')]; if (whole) return whole;
    return p.split(/\s+/).filter(w => !/^(de|du|des|la|le|les|un|une|d|l|et|a|au|aux|en)$/.test(w)).map(w => { w = w.replace(/^[dl]['’]/, ''); return FR[w] || (/s$/.test(w) && FR[w.slice(0, -1)]) || w; }).join(' ') || p;
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function get(u) { const r = await fetch(u, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000) }); if (r.status === 429) throw new Error('trop de demandes d’affilée, attends une quinzaine de secondes'); if (!r.ok) throw new Error('réponse ' + r.status); return r; }
  const dataUrl = b => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(r.error); r.readAsDataURL(b); });

  /* ---------- Iconify ---------- */
  async function icons(q, color) {
    const j = await (await get(`${ICO}/search?query=${encodeURIComponent(q)}&limit=999`)).json();
    const L = (j.icons || []).map(id => { const [p, n] = id.split(':'), c = j.collections[p] || {}, l = c.license || {}; return { p, n, c, l }; })
      .filter(x => !!x.c.palette === color && !/^(line-md|svg-spinners)$/.test(x.p) && !/\bNC\b/i.test(x.l.spdx || x.l.title || ''))
      .map(x => ({ name: x.n.replace(/-/g, ' '), thumb: `${ICO}/${x.p}/${x.n}.svg?height=64`, by: x.c.name, lic: x.l.title || 'licence inconnue', cite: /^CC-BY/i.test(x.l.spdx || ''), mono: !color,
        load: async () => ({ svg: await (await get(`${ICO}/${x.p}/${x.n}.svg?height=512` + (color ? '' : '&color=' + encodeURIComponent(cur)))).text() }) }));
    return { items: L, more: null };
  }

  /* ---------- Wikimedia Commons (domaine public et CC0 uniquement) ---------- */
  async function commons(params) {
    const u = WM + '?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', ...params });
    for (let n = 0; ; n++) { const j = await (await get(u)).json(); if (!j.error) return j; if (n > 1 || !/busy|maxlag/.test(j.error.code)) throw new Error(/busy/.test(j.error.code) ? 'banque surchargée' : j.error.code); await wait(3000 + n * 3000); }
  }
  async function files(q, type, off = 0) {
    const j = await commons({ generator: 'search', gsrnamespace: 6, gsrlimit: PAGE, gsroffset: off, gsrsearch: `${q} filetype:${type} haslicense:unrestricted`, iiurlwidth: 250 });
    const P = ((j.query || {}).pages || []).filter(p => p.imageinfo).sort((a, b) => a.index - b.index);
    return { more: j.continue ? () => files(q, type, j.continue.gsroffset) : null, items: P.map(p => {
      const i = p.imageinfo[0], m = i.extmetadata || {}, svg = i.mime === 'image/svg+xml', artist = new DOMParser().parseFromString((m.Artist || {}).value || '', 'text/html').body.textContent.trim().slice(0, 60);
      return { name: p.title.replace(/^File:|\.\w+$/g, ''), thumb: i.thumburl, by: artist, lic: (m.LicenseShortName || {}).value || 'libre', size: svg ? null : [i.width, i.height],
        load: async () => {
          if (svg && i.size < 1.5e6) return { svg: await (await get(i.url)).text() };
          /* Commons fournit des largeurs fixes : on change celle de la vignette, sans nouvelle recherche. */
          const big = w => i.thumburl.replace(/\/250px-/, `/${w}px-`), web = /jpeg|png|webp/.test(i.mime), L = [svg ? big(1920) : i.width > 3840 ? big(3840) : web ? i.url : i.width > 1920 ? big(1920) : i.thumburl]; if (!svg && i.width > 1920) L.push(big(1920));
          for (const u of L) try { return { blob: await (await get(u)).blob() }; } catch (e) { if (u === L[L.length - 1]) throw e; }
        } };
    }) };
  }
  const SRC = { color: q => icons(q, true), mono: q => icons(q, false), photo: q => files(q, 'bitmap'), draw: q => files(q, 'drawing') };

  const seen = new Map();
  async function find(type, q) { const k = type + '|' + q; if (!seen.has(k)) seen.set(k, await SRC[type](q)); const r = seen.get(k); return { items: [...r.items], more: r.more }; }

  /* ---------- Ajout sur la page ---------- */
  function libAdd(src, name, use) { const im = new Image(); im.src = src; im.title = name; im.alt = name; im.onclick = use; $('#lib').prepend(im); }
  const addImg = src => new Promise((ok, ko) => fabric.Image.fromURL(src, (i, err) => { if (err || !i || !i.width) return ko(new Error('image illisible')); i.scale(Math.min(W * .6 / i.width, H * .6 / i.height)); add(i); ok(i); }));
  const svgSrc = t => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t);
  /* Fabric ignore masques, filtres et motifs : ces SVG sont convertis en image haute définition. */
  async function raster(t) {
    const d = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement, vb = (d.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), w = vb[2] || parseFloat(d.getAttribute('width')) || 512, h = vb[3] || parseFloat(d.getAttribute('height')) || 512, k = 2400 / Math.max(w, h);
    if (!vb[2]) d.setAttribute('viewBox', `0 0 ${w} ${h}`); d.setAttribute('width', w * k); d.setAttribute('height', h * k);
    const im = new Image(); im.src = svgSrc(new XMLSerializer().serializeToString(d)); await im.decode();
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/png');
  }
  async function placeSvg(t) {
    if (!/<(mask|filter|pattern|image|foreignObject|symbol)\b/i.test(t)) {
      const o = await new Promise(r => { try { fabric.loadSVGFromString(t, (a, opt) => r([a, opt])); } catch (e) { r([]); } });
      if (o[0] && o[0].length && o[0].length < 1500) { const g = fabric.util.groupSVGElements(...o); g.scale(Math.min(W * .4 / g.width, H * .4 / g.height)); add(g); return; }
    }
    await addImg(await raster(t));
  }
  async function useFile(f) {
    if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name || '')) { const t = await f.text(); await placeSvg(t); libAdd(svgSrc(t), f.name || 'SVG', () => placeSvg(t)); }
    else { const s = await dataUrl(f); await addImg(s); libAdd(s, f.name || 'image', () => addImg(s)); }
  }
  async function pick(x, b) {
    if (b.disabled) return; b.disabled = true; info('Ajout en cours…');
    try {
      const d = await x.load(); if (d.svg) { await placeSvg(d.svg); libAdd(svgSrc(d.svg), x.name, () => placeSvg(d.svg)); } else await useFile(new File([d.blob], x.name, { type: d.blob.type }));
      info(`Ajouté : ${x.name}. ${x.lic}${x.by ? ', ' + x.by : ''}.` + (x.cite ? ' Cette licence demande de citer l’auteur si tu diffuses la couverture.' : ''));
    } catch (e) { info(`Impossible d’ajouter cet élément (${e.message}). Réessaie ou choisis-en un autre.`); }
    b.disabled = false;
  }

  /* ---------- Recherche ---------- */
  const info = t => $('#bi').textContent = t; let tok = 0, rest = [], more = null;
  function show(L) {
    L.forEach(x => { const b = document.createElement('button'), im = new Image(); im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.src = x.thumb; im.alt = x.name; im.onerror = () => b.remove(); b.title = `${x.name}${x.size ? `\n${x.size[0]} × ${x.size[1]} px` : ''}\n${x.by || 'Auteur non précisé'}\n${x.lic}`; b.append(im); b.onclick = () => pick(x, b); $('#br').append(b); });
    $('#bm').hidden = !rest.length && !more;
  }
  async function search() {
    const q = $('#pq').value.trim(); if (!q) return $('#pq').focus(); const t = ++tok, en = english(q); $('#br').replaceChildren(); $('#bm').hidden = true; rest = []; more = null; info('Recherche…');
    try {
      const r = await find($('#bt').value, en); if (t !== tok) return; rest = r.items; more = r.more;
      info(rest.length ? (en !== plain(q) ? `Résultats pour « ${en} ». ` : '') + 'Clique pour ajouter sur la page.' : 'Aucun résultat. Essaie un mot plus simple, en anglais, ou un autre type.'); show(rest.splice(0, PAGE));
    } catch (e) { if (t === tok) info(`La banque ne répond pas (${/fetch/i.test(e.message) ? 'connexion impossible ou trop de demandes' : e.message}). Réessaie dans un instant.`); }
  }
  $('#bg').onclick = search; $('#bt').onchange = () => $('#pq').value.trim() && search(); $('#pq').onkeydown = e => { if (e.key === 'Enter') search(); };
  $('#bm').onclick = async () => { const t = tok, b = $('#bm'); b.disabled = true; try { if (!rest.length && more) { const r = await more(); if (t !== tok) return; rest = r.items; more = r.more; } show(rest.splice(0, PAGE)); } catch (e) { info(`Suite indisponible (${e.message}). Réessaie.`); } finally { b.disabled = false; } };

  /* ---------- Glisser-déposer et coller ---------- */
  async function many(L) { for (const f of L) try { await useFile(f); info(`Ajouté : ${f.name || 'image collée'}.`); } catch (e) { info(`Fichier illisible : ${f.name || 'image'}. Utilise un JPG, un PNG ou un SVG.`); } }
  const imgs = d => [...d.files].filter(f => /^image\//.test(f.type) || /\.svg$/i.test(f.name));
  addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); const L = imgs(e.dataTransfer); L.length ? many(L) : info('Dépose une image JPG, PNG ou SVG.'); });
  addEventListener('paste', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; const L = imgs(e.clipboardData), t = e.clipboardData.getData('text/plain').trim();
    if (L.length) { e.preventDefault(); many(L); } else if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(t)) { e.preventDefault(); many([new File([t], 'SVG collé.svg', { type: 'image/svg+xml' })]); }
  });
  return { english, search, placeSvg };
})();
