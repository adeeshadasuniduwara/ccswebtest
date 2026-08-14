  // Prevent the browser from restoring the old scroll position on refresh —
  // always start at the top unless the URL itself points to a section (e.g. a #calendar link).
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (!window.location.hash) window.scrollTo(0, 0);

  document.getElementById('year').textContent = new Date().getFullYear();

  const moonIcon = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  const sunIcon = '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>';
  const autoIcon = '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>';
  const contrastIcon = '<circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 0 1 0 20z" fill="currentColor"/>';
  const THEME_COLOR = { dark: '#07070a', light: '#f7f7f9', contrast: '#000000' };
  const THEME_ICON = { light: moonIcon, dark: sunIcon, contrast: contrastIcon, system: autoIcon };
  const THEME_LABEL = { light: 'Light', dark: 'Dark', contrast: 'High Contrast', system: 'System' };

  function systemPrefersLight() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  }
  function resolveTheme(pref) {
    return pref === 'system' ? (systemPrefersLight() ? 'light' : 'dark') : pref;
  }
  function applyThemePreference(pref, animateIcon) {
    const resolved = resolveTheme(pref);
    document.documentElement.setAttribute('data-theme', resolved);
    document.getElementById('themeColorMeta')?.setAttribute('content', THEME_COLOR[resolved]);
    const btn = document.getElementById('themeToggleBtn');
    const icon = THEME_ICON[pref];
    const label = THEME_LABEL[pref];
    const iconEl = document.getElementById('themeIcon');
    btn.title = 'Theme: ' + label;
    if (animateIcon) {
      iconEl.style.transition = 'transform .35s ease, opacity .2s ease';
      iconEl.style.transform = 'rotate(-90deg)';
      iconEl.style.opacity = '0';
      setTimeout(() => {
        iconEl.innerHTML = icon;
        iconEl.style.transform = 'rotate(90deg)';
        requestAnimationFrame(() => {
          iconEl.style.transform = 'rotate(0deg)';
          iconEl.style.opacity = '1';
        });
      }, 180);
    } else {
      iconEl.innerHTML = icon;
    }
    localStorage.setItem('ccs-theme', pref);
  }

  // Seasonal accent colors — swaps the brand gradient during Avurudu and Christmas week, reverts automatically after.
  (function initSeasonalTheme() {
    const now = new Date();
    const month = now.getMonth() + 1, day = now.getDate();
    if (month === 4 && day >= 10 && day <= 17) {
      document.documentElement.classList.add('seasonal-avurudu');
    } else if (month === 12 && day >= 15 && day <= 26) {
      document.documentElement.classList.add('seasonal-christmas');
    }
  })();

  applyThemePreference(localStorage.getItem('ccs-theme') || 'system', false);

  // Keyboard shortcuts: Esc closes any open modal/dropdown, "/" focuses search (package search if visible, else chat)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay').forEach(m => { if (m.style.display !== 'none') m.style.display = 'none'; });
      document.getElementById('notifDropdown')?.classList.remove('open');
      document.getElementById('chatWindow')?.classList.remove('open');
      document.body.style.overflow = '';
      return;
    }
    if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      const pkgSearch = document.getElementById('packageSearchInput');
      const isVisible = pkgSearch && pkgSearch.getBoundingClientRect().top < window.innerHeight && pkgSearch.getBoundingClientRect().bottom > 0;
      if (isVisible) { e.preventDefault(); pkgSearch.focus(); }
      else { e.preventDefault(); document.getElementById('chatFab')?.click(); document.getElementById('chatInput')?.focus(); }
    }
  });

  // Manual "Reduce Motion" toggle — for people who want animations off regardless of OS setting
  (function initReduceMotionToggle() {
    const link = document.getElementById('reduceMotionToggle');
    if (!link) return;
    function apply(on) {
      document.documentElement.classList.toggle('motion-reduced', on);
      link.textContent = `Reduce Motion: ${on ? 'On' : 'Off'}`;
      link.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    apply(localStorage.getItem('ccs-reduce-motion') === '1');
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const on = document.documentElement.classList.contains('motion-reduced');
      localStorage.setItem('ccs-reduce-motion', on ? '0' : '1');
      apply(!on);
    });
  })();

  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    const current = localStorage.getItem('ccs-theme') || 'system';
    const cycle = ['light', 'dark', 'contrast', 'system'];
    const next = cycle[(cycle.indexOf(current) + 1) % cycle.length];
    applyThemePreference(next, true);
  });

  // While on "System", keep following the OS preference live (no page reload needed)
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if ((localStorage.getItem('ccs-theme') || 'system') === 'system') applyThemePreference('system', true);
    });
  }

  const i18nDict = {
    navServices: { en: 'Services', si: 'සේවා' },
    navPortfolio: { en: 'Portfolio', si: 'කෘති' },
    navPackages: { en: 'Packages', si: 'පැකේජ්' },
    navReviews: { en: 'Reviews', si: 'රිවිව්' },
    navAbout: { en: 'About', si: 'අප ගැන' },
    navTeam: { en: 'Team', si: 'කණ්ඩායම' },
    navLeaderboard: { en: 'Leaderboard', si: 'ලීඩර්බෝඩ්' },
    navCalendar: { en: 'Calendar', si: 'දින දර්ශනය' },
    navContact: { en: 'Contact', si: 'සම්බන්ධ වන්න' },
    navBook: { en: 'Book on WhatsApp', si: 'WhatsApp එකෙන් Book කරන්න' },
    heroEyebrow: { en: 'Photography · Videography · Dronography · Editing', si: 'ඡායාරූප · වීඩියෝ · ඩ්‍රෝන් · එඩිටින්' },
    heroLead: { en: "Creative Canvas Studio is a full-service visual studio — we shoot it, fly it, and edit it, so every story you tell looks exactly the way it deserves to.", si: 'Creative Canvas Studio ලංකාවේ full-service visual studio එකක් — අපි shoot කරනවා, drone පියාඹනවා, edit කරනවා, ඔබේ කතාව හොඳම විදිහට පෙන්නන්න.' },
    heroBookBtn: { en: 'Book a Session', si: 'Session එකක් Book කරන්න' },
    heroWorkBtn: { en: 'See Our Work', si: 'අපේ වැඩ බලන්න' },
    kickerServices: { en: 'What We Do', si: 'අපි කරන දේ' },
    kickerPortfolio: { en: 'Our Work', si: 'අපේ වැඩ' },
    kickerPackages: { en: 'Packages', si: 'පැකේජ්' },
    kickerReviews: { en: 'Client Reviews', si: 'Client Reviews' },
    kickerAbout: { en: 'About Us', si: 'අප ගැන' },
    kickerReferral: { en: 'Referral Program', si: 'Referral Program' },
    kickerCalendar: { en: 'Availability', si: 'Available දින' },
    kickerTeam: { en: 'Meet The Team', si: 'අපේ කණ්ඩායම' },
    kickerWhy: { en: 'Why Creative Canvas', si: 'ඇයි Creative Canvas' },
  };
  const heroTitleHtml = {
    en: 'We visualize.<br>We create.<br><span class="grad-text">We inspire.</span>',
    si: 'අපි දකිනවා.<br>අපි නිර්මාණය කරනවා.<br><span class="grad-text">අපි ආශ්වාදයක් වෙනවා.</span>'
  };
  function applyLanguage(lang) {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (i18nDict[key]) el.textContent = i18nDict[key][lang];
    });
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
      const key = el.getAttribute('data-i18n-html');
      if (key === 'heroTitle') el.innerHTML = heroTitleHtml[lang];
    });
    document.getElementById('langToggleBtn').textContent = lang === 'si' ? 'සිං' : 'EN';
    localStorage.setItem('ccs-lang', lang);
  }
  applyLanguage(localStorage.getItem('ccs-lang') || 'en');
  document.getElementById('langToggleBtn')?.addEventListener('click', () => {
    applyLanguage((localStorage.getItem('ccs-lang') || 'en') === 'en' ? 'si' : 'en');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* non-critical */ });
    });
  }
  const menuBtn = document.getElementById('menuBtn');
  const navLinks = document.getElementById('navLinks');
  menuBtn.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open);
  });
  navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    navLinks.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', false);
  }));

  // Scroll reveal animation
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
