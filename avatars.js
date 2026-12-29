// Inline cartoon SVG avatars for Mahi and Khushi (zero external assets).
(function () {
  let uid = 0;
  const SVGS = {
    Mahi: (cls, cid) => `
      <svg class="avatar ${cls}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#EAF2F5" stroke="#2F6479" stroke-width="2.5"/>
        <clipPath id="${cid}"><circle cx="32" cy="32" r="28.75"/></clipPath>
        <g clip-path="url(#${cid})">
          <!-- Wavy shoulder-length hair back -->
          <path d="M14 48 C13 33, 15 16, 32 15 C49 16, 51 33, 50 48 C48 53, 44 54, 42 50 L22 50 C20 54, 16 53, 14 48 Z" fill="#2A2429"/>
          <!-- Teal top -->
          <path d="M16 64 C16 52, 22 47, 32 47 C42 47, 48 52, 48 64 Z" fill="#2F6479"/>
          <path d="M26 47 Q32 53 38 47" stroke="#EAF2F5" stroke-width="2" stroke-linecap="round"/>
          <!-- Neck -->
          <rect x="28" y="40" width="8" height="9" rx="4" fill="#E3AA89"/>
          <!-- Face -->
          <circle cx="32" cy="30" r="13" fill="#EDB999"/>
          <!-- Front hair / fringe -->
          <path d="M19 29 C19 18, 25 14, 32 14 C40 14, 45 19, 45 28 C42 22, 36 20, 31 22 C26 24, 22 25, 19 29 Z" fill="#2A2429"/>
          <!-- Blush -->
          <ellipse cx="24" cy="33.5" rx="2.5" ry="1.4" fill="#E28B82" opacity="0.55"/>
          <ellipse cx="40" cy="33.5" rx="2.5" ry="1.4" fill="#E28B82" opacity="0.55"/>
          <!-- Eyes -->
          <circle cx="27" cy="30" r="1.8" fill="#1E293B"/>
          <circle cx="37" cy="30" r="1.8" fill="#1E293B"/>
          <circle cx="27.6" cy="29.3" r="0.6" fill="#FFFFFF"/>
          <circle cx="37.6" cy="29.3" r="0.6" fill="#FFFFFF"/>
          <!-- Smile -->
          <path d="M28.5 35.5 Q32 39 35.5 35.5" stroke="#8C4A3E" stroke-width="1.8" stroke-linecap="round"/>
        </g>
      </svg>`.trim(),

    Khushi: (cls, cid) => `
      <svg class="avatar ${cls}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#FDF1EA" stroke="#C48266" stroke-width="2.5"/>
        <clipPath id="${cid}"><circle cx="32" cy="32" r="28.75"/></clipPath>
        <g clip-path="url(#${cid})">
          <!-- High bun -->
          <circle cx="32" cy="13" r="7.5" fill="#2A2429"/>
          <path d="M26 17.5 Q32 19.5 38 17.5" stroke="#C48266" stroke-width="2.6" stroke-linecap="round"/>
          <!-- Terracotta top -->
          <path d="M16 64 C16 52, 22 47, 32 47 C42 47, 48 52, 48 64 Z" fill="#C48266"/>
          <path d="M26 47 Q32 52 38 47" stroke="#FDF1EA" stroke-width="2" stroke-linecap="round"/>
          <!-- Neck -->
          <rect x="28" y="40" width="8" height="9" rx="4" fill="#DC9F7C"/>
          <!-- Hair back -->
          <circle cx="32" cy="29" r="14.5" fill="#2A2429"/>
          <!-- Face -->
          <circle cx="32" cy="31" r="12.5" fill="#E8B08E"/>
          <!-- Parted bangs -->
          <path d="M19.5 29 C20 20, 26 17, 32 18 C38 17, 44 20, 44.5 29 C41 24, 36 22, 32 23.5 C28 22, 23 24, 19.5 29 Z" fill="#2A2429"/>
          <!-- Blush -->
          <ellipse cx="24" cy="34.5" rx="2.5" ry="1.4" fill="#DE8377" opacity="0.55"/>
          <ellipse cx="40" cy="34.5" rx="2.5" ry="1.4" fill="#DE8377" opacity="0.55"/>
          <!-- Eyes -->
          <circle cx="27" cy="31" r="1.8" fill="#1E293B"/>
          <circle cx="37" cy="31" r="1.8" fill="#1E293B"/>
          <circle cx="27.6" cy="30.3" r="0.6" fill="#FFFFFF"/>
          <circle cx="37.6" cy="30.3" r="0.6" fill="#FFFFFF"/>
          <!-- Playful smile -->
          <path d="M28 36 Q32 40 36 36" stroke="#8C4A3E" stroke-width="1.8" stroke-linecap="round"/>
        </g>
      </svg>`.trim()
  };

  function getSvg(name, sizeClass = 'avatar-md', celebrate = false) {
    const fn = SVGS[name];
    if (!fn) return '';
    const cls = [sizeClass, celebrate ? 'avatar-celebrate' : ''].filter(Boolean).join(' ');
    return fn(cls, `av-clip-${++uid}`);
  }

  function statusLabel(pct) {
    if (pct >= 100) return 'All done!';
    if (pct >= 90) return 'Almost done!';
    if (pct >= 50) return 'Halfway there';
    if (pct >= 1) return 'In progress';
    return 'Getting started';
  }

  window.JagrutiAvatars = { getSvg, statusLabel };
})();
