import { isEn } from './i18n';

/** Layer the letters so adjacent outlines never eat into the previous glyph. */
export function rallyLogo(modern: boolean) {
  const en = isEn();
  const first = en ? (modern ? 'BLOCK' : 'BRICK') : modern ? '疯狂' : '极速';
  const last = en ? (modern ? 'SQUAD' : 'RALLY') : modern ? '造车' : '拼装';
  const aria = en ? `${first} ${last}` : `${first}${last}`;
  const fontSize = en ? 84 : 108;
  return `<h1 aria-label="${aria}">
    <svg class="rr-logo" aria-hidden="true" viewBox="0 0 540 148">
      <defs>
        <linearGradient id="rr-silver" x2="0" y2="1">
          <stop offset=".49" stop-color="white"/><stop offset=".5" stop-color="#e3f9ff"/><stop offset="1" stop-color="#aedbff"/>
        </linearGradient>
        <linearGradient id="rr-gold" x2="0" y2="1">
          <stop offset="0" stop-color="#fff9a1"/><stop offset=".48" stop-color="#ffe73a"/><stop offset=".49" stop-color="#ffd117"/><stop offset="1" stop-color="#ff9418"/>
        </linearGradient>
        <g id="rr-type" font-size="${fontSize}" font-weight="1000">
          <text x="55" y="107" textLength="214" lengthAdjust="spacingAndGlyphs">${first}</text>
          <text x="271" y="107" textLength="214" lengthAdjust="spacingAndGlyphs">${last}</text>
        </g>
        <clipPath id="rr-halves"><rect x="269" width="240" height="148"/></clipPath>
      </defs>
      <g transform="translate(13 0) skewX(-10)" stroke-linejoin="round">
        <path fill="#ff3d26" stroke="#10264e" stroke-width="5" d="M3 44h101v14H28zm17 24h96v13H43zm414 16h78l-20 15h-58z"/>
        <path fill="#ffe433" d="M16 32h68v6H30zm25 58h38v6H52zm420 15h32l-14 7h-18z"/>
        <use href="#rr-type" stroke="#081933" stroke-width="22" y="12"/>
        <use href="#rr-type" stroke="#255797" stroke-width="18" y="7"/>
        <use href="#rr-type" stroke="#10264e" stroke-width="17"/>
        <use href="#rr-type" fill="url(#rr-silver)" stroke="white" stroke-width="3"/>
        <use href="#rr-type" fill="url(#rr-gold)" stroke="#ffe13b" stroke-width="3" clip-path="url(#rr-halves)"/>
        <path fill="#fff" stroke="#10264e" stroke-width="3" d="m487 3 5 12 13 4-13 5-5 13-4-13-13-5 13-4z"/>
      </g>
    </svg></h1>`;
}
