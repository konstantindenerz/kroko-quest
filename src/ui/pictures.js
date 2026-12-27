/** Colourful objects shown inside English tasks (scene kinds sign, card and box). */
export const PICTURES = {
  shoe:
    `<path d="M4 44V24l12 2 10 10 24 4q10 2 10 10H4z" fill="#ff7a3d"/><path d="M4 50h56v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#fff"/><path d="M22 34l-5 6M29 38l-5 6" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M4 24l12 2-2 10H4z" fill="#c4501c"/>`,
  door:
    `<rect x="12" y="4" width="40" height="58" rx="3" fill="#5d3a1c"/><rect x="16" y="8" width="32" height="54" fill="#8a5a33"/><rect x="21" y="13" width="22" height="18" rx="2" fill="#a8733f"/><rect x="21" y="37" width="22" height="18" rx="2" fill="#a8733f"/><circle cx="42" cy="34" r="3.5" fill="#ffc83d"/>`,
  talk:
    `<path d="M10 8h44a7 7 0 0 1 7 7v24a7 7 0 0 1-7 7H30L16 58V46h-6a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7z" fill="#7fd6d0"/><circle cx="20" cy="27" r="4.5" fill="#16142b"/><circle cx="32" cy="27" r="4.5" fill="#16142b"/><circle cx="44" cy="27" r="4.5" fill="#16142b"/>`,
  alarm:
    `<circle cx="15" cy="13" r="8" fill="#ff7a3d"/><circle cx="49" cy="13" r="8" fill="#ff7a3d"/><circle cx="32" cy="35" r="23" fill="#fff7e2" stroke="#16142b" stroke-width="6"/><path d="M32 35V21M32 35l10 6" stroke="#16142b" stroke-width="5" stroke-linecap="round"/><path d="M14 54l-5 7M50 54l5 7" stroke="#16142b" stroke-width="5" stroke-linecap="round"/>`,
  books:
    `<rect x="8" y="42" width="48" height="13" rx="3" fill="#ff7a3d"/><rect x="12" y="45" width="40" height="7" fill="#fff7e2"/><rect x="12" y="27" width="44" height="13" rx="3" fill="#3b82c4"/><rect x="16" y="30" width="36" height="7" fill="#fff7e2"/><rect x="6" y="12" width="44" height="13" rx="3" fill="#2f9e44"/><rect x="10" y="15" width="36" height="7" fill="#fff7e2"/>`,
  board:
    `<rect x="4" y="8" width="56" height="40" rx="3" fill="#8a5a33"/><rect x="8" y="12" width="48" height="32" fill="#1f5c3a"/><text x="32" y="35" text-anchor="middle" font-size="17" font-weight="800" fill="#fff7e2">ABC</text><path d="M18 48l-6 12M46 48l6 12" stroke="#8a5a33" stroke-width="5" stroke-linecap="round"/>`,
  run:
    `<circle cx="40" cy="11" r="7" fill="#16142b"/><path d="M38 20L28 36l12 8-4 16M28 36l-12 2-6 12M36 24l12 6 8-4M34 24l-12 0-6 8" fill="none" stroke="#16142b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 22h10M0 32h8" stroke="#ff7a3d" stroke-width="4" stroke-linecap="round"/>`,
  glass:
    `<rect x="12" y="4" width="40" height="7" rx="3" fill="#8a5a33"/><rect x="12" y="53" width="40" height="7" rx="3" fill="#8a5a33"/><path d="M16 11h32q0 14-16 21Q16 25 16 11zM16 53h32q0-14-16-21-16 7-16 21z" fill="#bfeeee"/><path d="M22 18h20q-2 8-10 12-8-4-10-12zM20 53h24q-2-9-12-11-10 2-12 11z" fill="#ffc83d"/>`,
  croc:
    `<path d="M4 24L22 8l16 10 22 4 2 14H8z" fill="#2f9e44"/><path d="M8 38l50 2-3 12-36 4z" fill="#1f7a35"/><path d="M26 37l4 8 4-8zm10 0l4 8 4-8zm10 0l4 8 4-8z" fill="#fff"/><path d="M20 16l14 2-2 8-11-2z" fill="#fff"/><circle cx="28" cy="21" r="3" fill="#16142b"/><path d="M17 12l19 4" stroke="#16142b" stroke-width="4" stroke-linecap="round"/><circle cx="56" cy="27" r="2" fill="#145c26"/>`,
  seal:
    `<path d="M6 52q4-30 26-34 14-3 20 8 4 10-6 14-8 3-10 10l22 2q-4 8-14 8H10q-6 0-4-8z" fill="#8fa3ad"/><path d="M30 44q-10 2-14 14h14z" fill="#6f8590"/><circle cx="42" cy="25" r="3" fill="#16142b"/><circle cx="52" cy="30" r="2.5" fill="#16142b"/><path d="M48 33l10 2M48 35l9 5" stroke="#16142b" stroke-width="1.6" stroke-linecap="round"/>`,
  ring:
    `<circle cx="32" cy="32" r="21" fill="none" stroke="#fff" stroke-width="15"/><circle cx="32" cy="32" r="21" fill="none" stroke="#ff7a3d" stroke-width="15" stroke-dasharray="33 33" transform="rotate(22 32 32)"/><circle cx="32" cy="32" r="28.5" fill="none" stroke="#16142b" stroke-width="2"/><circle cx="32" cy="32" r="13.5" fill="none" stroke="#16142b" stroke-width="2"/>`,
  back:
    `<path d="M26 8L6 26l20 18V32h12a10 10 0 0 1 0 20H22v10h16a20 20 0 0 0 0-40H26z" fill="#3b82c4"/>`,
  swim:
    `<circle cx="42" cy="20" r="8" fill="#16142b"/><path d="M8 30q10-14 26-6" fill="none" stroke="#16142b" stroke-width="7" stroke-linecap="round"/><path d="M2 42q8-8 15 0t15 0 15 0 15 0" fill="none" stroke="#3b82c4" stroke-width="6" stroke-linecap="round"/><path d="M2 54q8-8 15 0t15 0 15 0 15 0" fill="none" stroke="#7fd6d0" stroke-width="6" stroke-linecap="round"/>`,
  abc:
    `<rect x="4" y="12" width="26" height="26" rx="5" fill="#fff7e2" stroke="#d99a12" stroke-width="3"/><text x="17" y="33" text-anchor="middle" font-size="22" font-weight="800" fill="#16142b">A</text><rect x="34" y="12" width="26" height="26" rx="5" fill="#7fd6d0"/><text x="47" y="33" text-anchor="middle" font-size="22" font-weight="800" fill="#16142b">b</text><rect x="19" y="36" width="26" height="26" rx="5" fill="#ff7a3d"/><text x="32" y="57" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">c</text>`,
  compass:
    `<circle cx="32" cy="32" r="27" fill="#fff7e2" stroke="#8a5a33" stroke-width="6"/><path d="M32 10l8 22H24z" fill="#ff7a3d"/><path d="M32 54l-8-22h16z" fill="#9fb3b8"/><circle cx="32" cy="32" r="4" fill="#16142b"/>`,
  window:
    `<rect x="6" y="6" width="52" height="52" rx="4" fill="#8a5a33"/><rect x="12" y="12" width="18" height="18" fill="#bfe3f5"/><rect x="34" y="12" width="18" height="18" fill="#bfe3f5"/><rect x="12" y="34" width="18" height="18" fill="#9fd2ee"/><rect x="34" y="34" width="18" height="18" fill="#9fd2ee"/><path d="M15 27l10-12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  apple:
    `<path d="M32 20q-12-8-20 0t-2 24q6 14 14 14 4 0 8-2 4 2 8 2 8 0 14-14 6-16-2-24t-20 0z" fill="#ff7a3d"/><path d="M32 20q0-8 4-14" fill="none" stroke="#5d3a1c" stroke-width="4" stroke-linecap="round"/><path d="M36 12q10-8 16 0-10 8-16 0z" fill="#2f9e44"/><path d="M16 28q2-6 8-6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="4" stroke-linecap="round"/>`,
  pc:
    `<rect x="4" y="8" width="56" height="36" rx="5" fill="#16142b"/><rect x="9" y="13" width="46" height="26" rx="2" fill="#7fd6d0"/><path d="M15 31l10-10 8 7 8-10" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="26" y="44" width="12" height="8" fill="#16142b"/><rect x="16" y="52" width="32" height="6" rx="3" fill="#16142b"/>`,
  map:
    `<path d="M4 14l18-6 20 6 18-6v42l-18 6-20-6-18 6z" fill="#fff7e2" stroke="#d99a12" stroke-width="3" stroke-linejoin="round"/><path d="M22 8v42M42 14v42" stroke="#d99a12" stroke-width="2.5"/><path d="M12 42q10-10 18-2t18-14" fill="none" stroke="#ff7a3d" stroke-width="3.5" stroke-dasharray="5 4" stroke-linecap="round"/><circle cx="50" cy="24" r="5" fill="#ff7a3d"/>`,
  pencil:
    `<path d="M44 6l14 14-32 32-14-14z" fill="#ffc83d"/><path d="M44 6l14 14-6 6-14-14z" fill="#ff7a3d"/><path d="M12 38l14 14-20 6z" fill="#e9c58d"/><path d="M6 58l3-9 6 6z" fill="#16142b"/><path d="M22 34l22-22" stroke="#d99a12" stroke-width="3"/>`,
};

export const picture = (name) =>
  `<svg class="pic" viewBox="0 0 64 64" aria-hidden="true">${PICTURES[name] || ""}</svg>`;
