// Kinhold appearance: applied before the app draws, so there is no flash of the default look.
(function () {
  var PALETTES = {
    turmeric: ['Turmeric', '#f4b41a', '#c8341a'],
    ocean: ['Ocean', '#5bb8ea', '#0b6fa8'],
    mint: ['Mint', '#8fd6b4', '#1f7a55'],
    rose: ['Rose', '#f6a6b8', '#c2185b'],
    lavender: ['Lavender', '#c3b1f2', '#6a3fc9'],
    coral: ['Coral', '#ff9e7a', '#c4401a'],
    sand: ['Sand', '#e8d9bd', '#8a5a2b'],
    charcoal: ['Charcoal', '#2f2f33', '#e0532f']
  };
  var FONTS = {
    system: ['Phone default', ''],
    jakarta: ['Jakarta', 'Plus Jakarta Sans'],
    poppins: ['Poppins', 'Poppins'],
    nunito: ['Nunito', 'Nunito'],
    inter: ['Inter', 'Inter'],
    baloo: ['Baloo', 'Baloo 2'],
    mukta: ['Mukta', 'Mukta'],
    lora: ['Lora (serif)', 'Lora']
  };
  var DEF = { theme: 'system', palette: 'turmeric', band: '#f4b41a', accent: '#c8341a', font: 'system', size: 'm', corners: 'round', density: 'normal', tabs: { ration: true, repair: true, chore: true, bill: true }, labels: true, details: true, start: 'today' };
  var hex = function (v, d) { return typeof v == 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d };
  var pick = function (v, list, d) { return list.indexOf(v) >= 0 ? v : d };
  function clean(o) {
    o = o && typeof o == 'object' ? o : {};
    var t = o.tabs && typeof o.tabs == 'object' ? o.tabs : {};
    var pal = o.palette == 'custom' || PALETTES[o.palette] ? o.palette : DEF.palette;
    var a = {
      theme: pick(o.theme, ['system', 'light', 'dark'], DEF.theme),
      palette: pal,
      band: pal == 'custom' ? hex(o.band, DEF.band) : PALETTES[pal][1],
      accent: pal == 'custom' ? hex(o.accent, DEF.accent) : PALETTES[pal][2],
      font: FONTS[o.font] ? o.font : DEF.font,
      size: pick(o.size, ['s', 'm', 'l', 'xl'], DEF.size),
      corners: pick(o.corners, ['square', 'soft', 'round'], DEF.corners),
      density: pick(o.density, ['compact', 'normal', 'roomy'], DEF.density),
      tabs: { ration: t.ration !== false, repair: t.repair !== false, chore: t.chore !== false, bill: t.bill !== false },
      labels: o.labels !== false,
      details: o.details !== false,
      start: pick(o.start, ['today', 'ration', 'repair', 'chore', 'bill'], 'today')
    };
    if (a.start != 'today' && !a.tabs[a.start]) a.start = 'today';
    return a;
  }
  function lum(h) { var c = [1, 3, 5].map(function (i) { var x = parseInt(h.substr(i, 2), 16) / 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4) }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] }
  function css(a) {
    var light = lum(a.band) > .32, R = { square: 6, soft: 12, round: 18 }[a.corners];
    var f = FONTS[a.font][1];
    return ':root{--band:light-dark(' + a.band + ',color-mix(in srgb,' + a.band + ' 30%,#0b0a09));' +
      '--bandink:light-dark(' + (light ? '#1d1a16' : '#ffffff') + ',#f5efe6);' +
      '--fill:' + a.accent + ';--acc:light-dark(' + a.accent + ',color-mix(in srgb,' + a.accent + ' 65%,#fff));' +
      '--chip:light-dark(color-mix(in srgb,' + a.band + ' 22%,#fff),color-mix(in srgb,' + a.band + ' 22%,#121110));' +
      '--warn:light-dark(color-mix(in srgb,' + a.band + ' 55%,#000),' + a.band + ');--r:' + R + 'px}' +
      (f ? 'body,button,input,select,textarea{font-family:"' + f + '",system-ui,sans-serif}' : '');
  }
  function apply(raw, save) {
    var a = clean(raw), d = document.documentElement;
    var st = document.getElementById('kh-look');
    if (!st) { st = document.createElement('style'); st.id = 'kh-look'; document.head.appendChild(st) }
    st.textContent = css(a);
    if (a.theme == 'system') d.removeAttribute('data-theme'); else d.setAttribute('data-theme', a.theme);
    d.setAttribute('data-size', a.size); d.setAttribute('data-density', a.density);
    d.toggleAttribute('data-nolabels', !a.labels); d.toggleAttribute('data-nodetails', !a.details);
    var fam = FONTS[a.font][1], ln = document.getElementById('kh-font');
    if (fam) {
      var url = 'https://fonts.googleapis.com/css2?family=' + fam.replace(/ /g, '+') + ':wght@400;600;700;800&display=swap';
      if (!ln) { ln = document.createElement('link'); ln.id = 'kh-font'; ln.rel = 'stylesheet'; document.head.appendChild(ln) }
      if (ln.href != url) ln.href = url;
    } else if (ln) ln.remove();
    var dark = a.theme == 'dark' || (a.theme == 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    var bar = dark ? getComputedStyle(d).getPropertyValue('--band') : a.band;
    document.querySelectorAll('meta[name=theme-color]').forEach(function (m, i) { if (i) m.remove(); else { m.removeAttribute('media'); m.content = dark ? '#16130f' : a.band } });
    if (save !== false) try { localStorage.setItem('kh-look', JSON.stringify(a)) } catch (e) { }
    return a;
  }
  var saved = null; try { saved = JSON.parse(localStorage.getItem('kh-look') || 'null') } catch (e) { }
  window.KH_LOOK = { PALETTES: PALETTES, FONTS: FONTS, DEF: DEF, clean: clean, apply: apply, current: apply(saved, false) };
})();
