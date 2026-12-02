/* Storm Ship - original SVG sailor characters (drawn in code, no external art). */
(function (root) {
  'use strict';
  var LOOKS = {
    player:   { skin: '#f3c892', shirt: '#2f86e8', trim: '#ffd34d', hat: 'sou', hatC: '#ffd34d', hair: '#5a3516' },
    Salty:    { skin: '#d9a066', shirt: '#233b66', trim: '#f2f2f2', hat: 'sou', hatC: '#e8b400', hair: '#d8d8d8', beard: 'full', beardC: '#e2e2e2' },
    Maggie:   { skin: '#f0c9a0', shirt: '#b8497a', trim: '#f7d6e6', hat: 'bun', hatC: '#c9c9d4', hair: '#c9c9d4' },
    Pip:      { skin: '#f6cfa0', shirt: '#f28a1a', trim: '#fff', hat: 'beanie', hatC: '#e0323c', hatC2: '#fff', hair: '#6b3b17' },
    Grimshaw: { skin: '#c98a5a', shirt: '#8e1f2a', trim: '#2a2a2a', hat: 'bald', hair: '#222', beard: 'stache', beardC: '#2a1a10', brow: true },
    Lizzy:    { skin: '#f1bf92', shirt: '#14958f', trim: '#e9fffb', hat: 'bandana', hatC: '#d8334a', hair: '#8a2d12' },
    Ned:      { skin: '#e8b98a', shirt: '#4a63b8', trim: '#dfe6ff', hat: 'cap', hatC: '#2c3a63', hair: '#3a2a1a' },
    Barnabas: { skin: '#e4b48b', shirt: '#5b2b7a', trim: '#e6c35a', hat: 'tricorn', hatC: '#1f1b2b', hair: '#222', beard: 'stache', beardC: '#222', glasses: 'monocle' },
    Docks:    { skin: '#b97c4f', shirt: '#7a8a2a', trim: '#f4eec2', hat: 'straw', hatC: '#e1c36b', hair: '#222' },
    Rosa:     { skin: '#8d5a3a', shirt: '#f4f4f4', trim: '#d44a4a', hat: 'toque', hatC: '#fff', hair: '#1b1b1b' },
    Moss:     { skin: '#efc8a2', shirt: '#2f7a46', trim: '#d3f0d9', hat: 'beanie', hatC: '#d1b33a', hatC2: '#2f7a46', hair: '#3a2a1a', glasses: 'round' },
    Tilly:    { skin: '#f6d2b0', shirt: '#d1479b', trim: '#fff', hat: 'bald', hair: '#e2561a', glasses: 'shades', hairstyle: true },
    Gus:      { skin: '#e9c3a6', shirt: '#6b7280', trim: '#e5e7eb', hat: 'ushanka', hatC: '#8b95a5', hair: '#444' }
  };
  var FALLBACK = LOOKS.Ned;

  function hat(l) {
    var c = l.hatC || '#444', c2 = l.hatC2 || '#fff';
    switch (l.hat) {
      case 'sou': return '<path d="M24 30 Q50 -4 76 30Z" fill="' + c + '"/><ellipse cx="50" cy="29" rx="33" ry="7" fill="' + c + '"/><path d="M70 30 Q88 36 92 52 Q76 44 66 36Z" fill="' + c + '"/><rect x="26" y="24" width="48" height="4" fill="#0003"/>';
      case 'beanie': return '<path d="M24 32 Q50 -8 76 32Z" fill="' + c + '"/><rect x="24" y="27" width="52" height="9" rx="4" fill="' + c2 + '"/><circle cx="50" cy="6" r="6" fill="' + c2 + '"/>';
      case 'bandana': return '<path d="M24 32 Q50 8 76 32 L76 38 Q50 22 24 38Z" fill="' + c + '"/><circle cx="40" cy="26" r="1.8" fill="#fff"/><circle cx="52" cy="22" r="1.8" fill="#fff"/><circle cx="63" cy="27" r="1.8" fill="#fff"/><path d="M76 34 L90 28 L86 40 L92 46 L76 40Z" fill="' + c + '"/>';
      case 'cap': return '<path d="M25 32 Q50 -2 75 32Z" fill="' + c + '"/><path d="M52 32 Q80 28 90 36 Q70 40 52 36Z" fill="' + c + '"/><circle cx="50" cy="8" r="2.5" fill="#fff"/>';
      case 'straw': return '<ellipse cx="50" cy="29" rx="40" ry="8" fill="' + c + '"/><path d="M30 29 Q50 0 70 29Z" fill="' + c + '"/><rect x="31" y="24" width="38" height="5" fill="#b0452f"/><path d="M14 29 Q50 36 86 29" stroke="#0002" stroke-width="1.5" fill="none"/>';
      case 'toque': return '<rect x="30" y="8" width="40" height="22" rx="4" fill="#fff"/><circle cx="32" cy="10" r="9" fill="#fff"/><circle cx="50" cy="5" r="10" fill="#fff"/><circle cx="68" cy="10" r="9" fill="#fff"/><rect x="29" y="25" width="42" height="6" fill="#e6e6e6"/>';
      case 'tricorn': return '<polygon points="8,32 50,0 92,32 78,36 50,28 22,36" fill="' + c + '"/><path d="M8 32 L50 0 L92 32" stroke="#e6c35a" stroke-width="2.4" fill="none"/><circle cx="50" cy="16" r="4" fill="#d62f3f"/>';
      case 'ushanka': return '<path d="M24 32 Q50 -4 76 32Z" fill="' + c + '"/><rect x="18" y="26" width="12" height="30" rx="6" fill="' + c + '"/><rect x="70" y="26" width="12" height="30" rx="6" fill="' + c + '"/><rect x="24" y="26" width="52" height="8" rx="4" fill="#cfd6e0"/>';
      case 'bun': return '<circle cx="50" cy="8" r="9" fill="' + c + '"/><path d="M24 40 Q22 14 50 14 Q78 14 76 40 Q70 26 50 26 Q30 26 24 40Z" fill="' + c + '"/><path d="M18 62 Q50 80 82 62 L82 74 Q50 90 18 74Z" fill="#7a2a50"/>';
      default: return '';
    }
  }
  function beard(l) {
    if (l.beard === 'full') return '<path d="M26 44 Q26 78 50 78 Q74 78 74 44 Q62 56 50 54 Q38 56 26 44Z" fill="' + l.beardC + '"/>';
    if (l.beard === 'stache') return '<path d="M36 55 Q43 48 50 54 Q57 48 64 55 Q57 60 50 57 Q43 60 36 55Z" fill="' + l.beardC + '"/>';
    return '';
  }
  function glasses(l) {
    if (l.glasses === 'round') return '<g fill="none" stroke="#222" stroke-width="2"><circle cx="40" cy="40" r="8"/><circle cx="60" cy="40" r="8"/><path d="M48 40 H52"/></g>';
    if (l.glasses === 'monocle') return '<g fill="none" stroke="#d9b13a" stroke-width="2"><circle cx="60" cy="40" r="8"/><path d="M60 48 Q62 62 56 70"/></g>';
    if (l.glasses === 'shades') return '<g><rect x="30" y="34" width="18" height="11" rx="4" fill="#111"/><rect x="52" y="34" width="18" height="11" rx="4" fill="#111"/><rect x="47" y="37" width="6" height="2.5" fill="#111"/></g>';
    return '';
  }
  // face expressions: eyes, brows, mouth
  function face(kind, l) {
    var eyes = '<ellipse cx="40" cy="40" rx="5.5" ry="6.5" fill="#fff"/><ellipse cx="60" cy="40" rx="5.5" ry="6.5" fill="#fff"/><circle cx="41" cy="41" r="2.8" fill="#1a1a1a"/><circle cx="59" cy="41" r="2.8" fill="#1a1a1a"/>';
    var brows = '', mouth = '', extra = '', bc = l.brow ? '#111' : '#3a2412', bw = l.brow ? 4.6 : 3;
    var hideEyes = l.glasses === 'shades';
    switch (kind) {
      case 'angry':
        brows = '<path d="M31 29 L47 36 M69 29 L53 36" stroke="' + bc + '" stroke-width="' + (bw + 1) + '" stroke-linecap="round"/>';
        mouth = '<path d="M40 60 Q50 50 60 60" stroke="#3a1010" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="43" y="56" width="14" height="3" fill="#fff" opacity=".9"/>';
        extra = '<circle cx="33" cy="49" r="4" fill="#ff4d4d" opacity=".45"/><circle cx="67" cy="49" r="4" fill="#ff4d4d" opacity=".45"/>'; break;
      case 'scared':
        eyes = '<ellipse cx="40" cy="40" rx="7" ry="8.5" fill="#fff"/><ellipse cx="60" cy="40" rx="7" ry="8.5" fill="#fff"/><circle cx="40" cy="40" r="2" fill="#1a1a1a"/><circle cx="60" cy="40" r="2" fill="#1a1a1a"/>';
        brows = '<path d="M32 27 L46 25 M68 27 L54 25" stroke="' + bc + '" stroke-width="' + bw + '" stroke-linecap="round"/>';
        mouth = '<ellipse cx="50" cy="58" rx="6" ry="7.5" fill="#4a1414"/>';
        extra = '<path d="M76 24 Q80 32 76 36 Q72 32 76 24Z" fill="#7fd4ff"/>'; break;
      case 'money':
        eyes = '<circle cx="40" cy="40" r="7" fill="#ffd34d" stroke="#b8860b" stroke-width="1.5"/><circle cx="60" cy="40" r="7" fill="#ffd34d" stroke="#b8860b" stroke-width="1.5"/><text x="40" y="44" font-size="10" font-weight="900" text-anchor="middle" fill="#8a5a00" font-family="Arial">$</text><text x="60" y="44" font-size="10" font-weight="900" text-anchor="middle" fill="#8a5a00" font-family="Arial">$</text>';
        brows = '<path d="M32 29 Q40 25 47 29 M53 29 Q60 25 68 29" stroke="' + bc + '" stroke-width="' + bw + '" fill="none" stroke-linecap="round"/>';
        mouth = '<path d="M38 55 Q50 70 62 55Z" fill="#4a1414"/><rect x="42" y="55" width="16" height="4" fill="#fff"/>'; break;
      case 'deal':
        brows = '<path d="M32 30 L47 31 M53 29 Q60 24 68 28" stroke="' + bc + '" stroke-width="' + bw + '" fill="none" stroke-linecap="round"/>';
        mouth = '<path d="M40 58 Q52 66 62 55" stroke="#3a1010" stroke-width="3" fill="none" stroke-linecap="round"/>'; break;
      case 'happy':
        brows = '<path d="M32 30 Q40 25 47 30 M53 30 Q60 25 68 30" stroke="' + bc + '" stroke-width="' + bw + '" fill="none" stroke-linecap="round"/>';
        mouth = '<path d="M38 55 Q50 68 62 55" stroke="#3a1010" stroke-width="3" fill="#6a1c1c" stroke-linecap="round"/>';
        extra = '<circle cx="33" cy="50" r="4" fill="#ff8a8a" opacity=".4"/><circle cx="67" cy="50" r="4" fill="#ff8a8a" opacity=".4"/>'; break;
      case 'nervous':
        brows = '<path d="M32 27 L46 30 M68 27 L54 30" stroke="' + bc + '" stroke-width="' + bw + '" stroke-linecap="round"/>';
        mouth = '<rect x="40" y="54" width="20" height="9" rx="3" fill="#fff" stroke="#3a1010" stroke-width="2"/><path d="M45 54 V63 M50 54 V63 M55 54 V63" stroke="#3a1010" stroke-width="1.2"/>';
        extra = '<path d="M74 22 Q78 30 74 34 Q70 30 74 22Z" fill="#7fd4ff"/>'; break;
      default: // neutral
        brows = '<path d="M32 31 L47 31 M53 31 L68 31" stroke="' + bc + '" stroke-width="' + bw + '" stroke-linecap="round"/>';
        mouth = '<path d="M42 59 L58 59" stroke="#3a1010" stroke-width="3" stroke-linecap="round"/>';
    }
    return (hideEyes ? '' : eyes) + (hideEyes ? '' : brows) + extra + mouth;
  }
  // vb: 'full' (default) or 'head'
  function svg(name, kind, vb) {
    var l = LOOKS[name] || FALLBACK;
    var hair = l.hair || '#222';
    var hairBack = (l.hat === 'bun' || l.hat === 'bald' && l.hairstyle) ? '<path d="M22 46 Q20 14 50 14 Q80 14 78 46 Q74 24 50 24 Q26 24 22 46Z" fill="' + hair + '"/>' : '';
    var hairTop = (l.hat === 'bald' && l.hairstyle) ? '<path d="M24 38 Q28 10 52 12 Q76 12 76 40 Q66 22 50 24 Q34 22 24 38Z" fill="' + hair + '"/><circle cx="26" cy="46" r="8" fill="' + hair + '"/><circle cx="74" cy="46" r="8" fill="' + hair + '"/>' : '';
    var sideHair = (l.hat === 'beanie' || l.hat === 'cap' || l.hat === 'bandana' || l.hat === 'straw' || l.hat === 'sou' || l.hat === 'tricorn') ? '<path d="M24 38 Q22 52 26 58 L30 40Z M76 38 Q78 52 74 58 L70 40Z" fill="' + hair + '"/>' : '';
    var body = '<path d="M12 122 Q12 74 50 70 Q88 74 88 122Z" fill="' + l.shirt + '"/><path d="M12 122 Q12 74 50 70 Q88 74 88 122" fill="none" stroke="#0004" stroke-width="2"/>' +
      '<path d="M36 72 L50 90 L64 72Z" fill="' + l.trim + '"/><path d="M50 90 V122" stroke="' + l.trim + '" stroke-width="3" opacity=".7"/>' +
      '<circle cx="50" cy="104" r="2" fill="' + l.trim + '"/><circle cx="50" cy="114" r="2" fill="' + l.trim + '"/>' +
      '<rect x="43" y="62" width="14" height="12" fill="' + l.skin + '"/><rect x="43" y="62" width="14" height="5" fill="#0002"/>';
    var arm = '<g class="arm" style="transform-origin:50px 86px"><rect x="48" y="80" width="40" height="11" rx="5.5" fill="' + l.shirt + '" stroke="#0003" stroke-width="1.5"/><rect x="82" y="82" width="9" height="7" rx="3" fill="' + l.trim + '"/><circle cx="96" cy="85.5" r="6.2" fill="' + l.skin + '" stroke="#0003" stroke-width="1"/><rect x="98" y="83" width="14" height="5.4" rx="2.7" fill="' + l.skin + '" stroke="#0003" stroke-width="1"/></g>';
    var head = '<circle cx="24.5" cy="44" r="5.5" fill="' + l.skin + '"/><circle cx="75.5" cy="44" r="5.5" fill="' + l.skin + '"/><circle cx="50" cy="42" r="26" fill="' + l.skin + '"/><ellipse cx="42" cy="30" rx="10" ry="5" fill="#fff" opacity=".12"/>';
    var inner = hairBack + body + (vb === 'head' ? '' : arm) + head + hairTop + sideHair + face(kind, l) + beard(l) + glasses(l) + hat(l);
    var view = vb === 'head' ? '14 -4 72 76' : '-6 -6 112 132';
    return '<svg viewBox="' + view + '" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">' + inner + '</svg>';
  }
  root.Avatars = { svg: svg, LOOKS: LOOKS };
})(window);
