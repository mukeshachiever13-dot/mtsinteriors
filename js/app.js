/**
 * MTS Interior Designer — Application Controller
 */
(function (global) {
  'use strict';

  var ROUTES = ['home', 'login', 'register', 'dashboard'];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var dashState = null;
  var currentView = 'overview';
  var lightboxIndex = 0;
  var lastFocusedFig = null;
  var revealInitialized = false;

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function toast(message) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      t.classList.remove('show');
    }, 3400);
  }

  function setError(id, message) {
    var target = document.getElementById(id);
    if (target) target.textContent = message || '';
  }

  /* ---------- Contact Hydration ---------- */
  function initContact() {
    var cfg = global.MTS_CONFIG || {};
    var c = cfg.contact || {};
    var list = $('#contactList');
    if (!list) return;

    list.innerHTML = '';
    var waDigits = (c.whatsapp || c.phone || '').replace(/\D/g, '');
    var items = [
      { label: 'Website', value: cfg.domain || 'mtsinteriorwork.com', href: 'https://' + (cfg.domain || 'mtsinteriorwork.com') },
      c.phone ? { label: 'Call', value: c.phone, href: 'tel:' + c.phone.replace(/\s+/g, '') } : null,
      c.whatsapp ? { label: 'WhatsApp', value: c.whatsapp, href: 'https://wa.me/' + waDigits } : null,
      c.email ? { label: 'Email', value: c.email, href: 'mailto:' + c.email } : null,
      c.address ? { label: 'Studio', value: c.address, href: null } : null
    ].filter(Boolean);

    items.forEach(function (item) {
      var row = el('div', { className: 'contact-item' });
      row.appendChild(el('span', { className: 'mono' }, item.label));
      if (item.href) {
        var link = el('a', { href: item.href }, item.value);
        if (item.href.indexOf('https://') === 0) {
          link.setAttribute('target', '_blank');
          link.setAttribute('rel', 'noopener');
        }
        row.appendChild(link);
      } else {
        row.appendChild(el('span', null, item.value));
      }
      list.appendChild(row);
    });

    var footContact = $('#footContact');
    if (footContact) {
      var parts = [cfg.domain || 'mtsinteriorwork.com'];
      if (c.phone) parts.push(c.phone);
      if (c.email) parts.push(c.email);
      footContact.textContent = parts.join(' · ');
    }
  }

  /* ---------- Theme Toggle ---------- */
  function getEffectiveTheme() {
    var explicit = document.documentElement.getAttribute('data-theme');
    if (explicit) return explicit;
    return global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function syncThemeIcon() {
    var btn = $('#themeBtn');
    if (!btn) return;
    var isDark = getEffectiveTheme() === 'dark';
    btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    btn.setAttribute('title', isDark ? 'Light theme' : 'Dark theme');
    var sun = $('#iconSun');
    var moon = $('#iconMoon');
    if (sun && moon) {
      sun.style.display = isDark ? 'block' : 'none';
      moon.style.display = isDark ? 'none' : 'block';
    }
  }

  function initTheme() {
    try {
      var saved = global.localStorage.getItem('mts_theme');
      if (saved === 'light' || saved === 'dark') {
        document.documentElement.setAttribute('data-theme', saved);
      }
    } catch (err) {}

    syncThemeIcon();

    var btn = $('#themeBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        var next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        try { global.localStorage.setItem('mts_theme', next); } catch (err) {}
        syncThemeIcon();
        var active = $('.route.active');
        if (active && active.dataset.route === 'dashboard' && dashState) {
          drawChart(dashState.areas);
        }
      });
    }
  }

  /* ---------- Navigation & Hash Router ---------- */
  function renderNavAuth() {
    var wrap = $('#navAuth');
    if (wrap) wrap.innerHTML = '';
  }

  function closeMobileMenu() {
    var nav = $('#nav');
    var menuBtn = $('#menuBtn');
    if (nav) nav.classList.remove('open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function route() {
    var hash = (global.location.hash || '#home').slice(1);
    if (ROUTES.indexOf(hash) < 0) hash = 'home';

    var sess = global.MTSApi.getSession();
    if (hash === 'dashboard' && !sess) {
      hash = 'login';
      if (global.location.hash !== '#login') {
        global.history.replaceState(null, '', '#login');
      }
    }
    if ((hash === 'login' || hash === 'register') && sess) {
      hash = 'dashboard';
      global.history.replaceState(null, '', '#dashboard');
    }

    $$('.route').forEach(function (sec) {
      sec.classList.toggle('active', sec.dataset.route === hash);
    });

    renderNavAuth();
    closeMobileMenu();

    if (hash === 'dashboard') loadDashboard();
    if (hash === 'home') setupReveal();

    global.scrollTo(0, 0);
  }

  /* ---------- Hero Carousel ---------- */
  function initHeroCarousel() {
    var carousel = $('#heroCarousel');
    var slides = $$('.hero-slide');
    var dots = $$('#heroDots button');
    if (!carousel || !slides.length) return;

    var index = 0;
    var timer = null;
    var reduced = global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function showSlide(nextIdx) {
      index = (nextIdx + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        s.classList.toggle('is-active', i === index);
      });
      dots.forEach(function (d, i) {
        var active = i === index;
        d.classList.toggle('is-active', active);
        d.setAttribute('aria-selected', String(active));
      });
    }

    function stopAuto() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function startAuto() {
      if (reduced || slides.length < 2) return;
      stopAuto();
      timer = setInterval(function () {
        showSlide(index + 1);
      }, 5500);
    }

    var prevBtn = $('#heroPrev');
    var nextBtn = $('#heroNext');
    if (prevBtn) prevBtn.addEventListener('click', function () { showSlide(index - 1); startAuto(); });
    if (nextBtn) nextBtn.addEventListener('click', function () { showSlide(index + 1); startAuto(); });

    dots.forEach(function (dot) {
      dot.addEventListener('click', function () {
        showSlide(Number(dot.dataset.slide) || 0);
        startAuto();
      });
    });

    carousel.addEventListener('mouseenter', stopAuto);
    carousel.addEventListener('mouseleave', startAuto);
    startAuto();
  }

  /* ---------- Horizontal Card Carousels ---------- */
  function wireCarousel(trackId, prevId, nextId) {
    var track = document.getElementById(trackId);
    var prev = document.getElementById(prevId);
    var next = document.getElementById(nextId);
    if (!track) return;

    function scrollByCard(dir) {
      var first = track.firstElementChild;
      var step = first ? first.getBoundingClientRect().width + 20 : 300;
      track.scrollBy({ left: dir * step, behavior: 'smooth' });
    }

    if (prev) prev.addEventListener('click', function () { scrollByCard(-1); });
    if (next) next.addEventListener('click', function () { scrollByCard(1); });
  }

  function initCarousels() {
    wireCarousel('svcTrack', 'svcPrev', 'svcNext');
    wireCarousel('delTrack', 'delPrev', 'delNext');

    $$('[data-open-img]').forEach(function (card) {
      var openSingle = function () {
        var src = card.dataset.openImg;
        var cap = card.dataset.openCap || '';
        $('#lbImg').src = src;
        $('#lbImg').alt = cap;
        $('#lbCapText').textContent = cap;
        $('#lbCount').textContent = 'MTS Home';
        $('#lb').hidden = false;
        document.body.style.overflow = 'hidden';
        $('#lbX').focus();
      };
      card.addEventListener('click', openSingle);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openSingle();
        }
      });
    });

    $$('.cat-card[data-jump]').forEach(function (card) {
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          card.click();
        }
      });
    });
  }

  /* ---------- Design Guide Reader Modal ---------- */
  var GUIDES = {
    wardrobes: {
      kicker: 'Design Guide · Wardrobes',
      title: 'Stunning Wardrobe & Dressing Ideas for Modern Bedrooms',
      img: 'img/m9.jpg',
      paragraphs: [
        'Smart wardrobe planning balances hanging height, deep drawer stacks and loft storage around the room’s natural light and door swing clearance.',
        'Pairing walnut laminate or veneer shutters with an integrated dressing mirror, concealed LED strips and lockable jewellery drawers keeps bedrooms serene and clutter-free.',
        'Ask our team for soft-close hinges, 18 mm BWP or HDHMR carcasses and custom internal organizers tailored to your clothing needs.'
      ]
    },
    pooja: {
      kicker: 'Design Guide · Pooja Rooms',
      title: 'CNC Jali & Backlit Pooja Unit Designs: What Works Best',
      img: 'img/m6.jpg',
      paragraphs: [
        'CNC cut-out motifs — such as Ganesha, lotus petals, temple bells and circular jalis — turn closed pooja doors into architectural focal points even when not in use.',
        'Warm 3000K recessed LED backlighting softens crisp acrylic or glossy ivory panels while brass bells and knobs bring timeless warmth.',
        'For compact homes, wall-framed pooja cabinets with deep bottom drawers for lamps, incense and trays maximize storage without crowding the foyer.'
      ]
    },
    materials: {
      kicker: 'Design Guide · Materials',
      title: 'BWP Plywood vs. HDHMR: Understanding What We Quote',
      img: 'img/m3.jpg',
      paragraphs: [
        'Boiling Water Proof (BWP) 18 mm plywood is ideal for wet zones such as sink cabinets and lower kitchen boxes because of its high moisture resistance and screw-holding strength.',
        'High-Density High-Moisture Resistance (HDHMR) boards offer an exceptionally smooth, warp-resistant core perfect for CNC jali cut-outs, PU gloss finishes and routered shutter profiles.',
        'Every MTS quote clearly names the board grade, thickness, laminate or acrylic finish, countertop stone and hardware so you always know exactly what is being built.'
      ]
    },
    teak: {
      kicker: 'Design Guide · Craftsmanship',
      title: 'Hand-Carved Teak vs. Veneer Panels for Doors & Mandirs',
      img: 'img/m5.jpg',
      paragraphs: [
        'Seasoned solid teak is unmatched for deep 3D temple carvings, floral crests, settees and main door frames where structural longevity and tactile depth matter most.',
        'Teak veneer over stable plywood or HDHMR is a practical, lighter alternative for expansive wall panelling, tall pooja shutters and wardrobes when matching wood grain across wide surfaces is the goal.',
        'Many MTS homes combine both — solid carved teak crests paired with clean veneer frames — achieving heirloom character at a balanced budget.'
      ]
    }
  };

  function initGuides() {
    var modal = $('#guideModal');
    if (!modal) return;

    function openGuide(key) {
      var data = GUIDES[key];
      if (!data) return;
      $('#guideKicker').textContent = data.kicker;
      $('#guideTitle').textContent = data.title;
      $('#guideImg').src = data.img;
      $('#guideImg').alt = data.title;
      var textWrap = $('#guideText');
      textWrap.innerHTML = '';
      data.paragraphs.forEach(function (para) {
        textWrap.appendChild(el('p', null, para));
      });
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      $('#guideClose').focus();
    }

    function closeGuide() {
      modal.hidden = true;
      document.body.style.overflow = '';
    }

    $$('.guide-card').forEach(function (card) {
      card.addEventListener('click', function () { openGuide(card.dataset.guide); });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openGuide(card.dataset.guide);
        }
      });
    });

    $('#guideClose').addEventListener('click', closeGuide);
    $('#guideDoneBtn').addEventListener('click', closeGuide);
    $('#guideEnquireBtn').addEventListener('click', function () {
      closeGuide();
      var enq = document.getElementById('enquire');
      if (enq) enq.scrollIntoView({ behavior: 'smooth' });
    });
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeGuide();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeGuide();
    });
  }

  /* ---------- Floating WhatsApp Action ---------- */
  function initFloatingActions() {
    var waBtn = $('#fabWhatsApp');
    if (!waBtn) return;
    waBtn.addEventListener('click', function () {
      var cfg = global.MTS_CONFIG || {};
      var waNum = (cfg.contact && (cfg.contact.whatsapp || cfg.contact.phone) ? (cfg.contact.whatsapp || cfg.contact.phone) : '').replace(/\D/g, '');
      if (waNum) {
        var text = encodeURIComponent('Hi MTS Interior Designer, I would like to book a free interior consultation.');
        global.open('https://wa.me/' + waNum + '?text=' + text, '_blank', 'noopener');
      } else {
        var enq = document.getElementById('enquire');
        if (enq) enq.scrollIntoView({ behavior: 'smooth' });
        toast('Add your WhatsApp number in js/config.js to enable WhatsApp chat.');
      }
    });
  }

  function initNavigation() {
    global.addEventListener('hashchange', route);

    document.addEventListener('click', function (e) {
      var jump = e.target.closest('[data-jump]');
      if (!jump) return;
      e.preventDefault();
      var targetId = jump.dataset.jump;
      var scrollTarget = function () {
        var node = document.getElementById(targetId);
        if (node) node.scrollIntoView({ behavior: 'smooth' });
      };
      if ((global.location.hash || '#home') !== '#home') {
        global.location.hash = '#home';
        setTimeout(scrollTarget, 120);
      } else {
        scrollTarget();
      }
      closeMobileMenu();
    });

    var menuBtn = $('#menuBtn');
    if (menuBtn) {
      menuBtn.addEventListener('click', function () {
        var open = $('#nav').classList.toggle('open');
        menuBtn.setAttribute('aria-expanded', String(open));
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMobileMenu();
    });
  }

  /* ---------- Scroll Reveal & Process Line ---------- */
  function setupReveal() {
    if (revealInitialized) return;
    revealInitialized = true;

    var els = $$('.rv');
    if (!('IntersectionObserver' in global)) {
      els.forEach(function (node) { node.classList.add('in'); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('pre');
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    els.forEach(function (node) {
      var rect = node.getBoundingClientRect();
      if (rect.top > global.innerHeight * 0.96) {
        node.classList.add('pre');
        io.observe(node);
      } else {
        node.classList.add('in');
      }
    });

    // Safety fallback so nothing ever stays hidden
    setTimeout(function () {
      els.forEach(function (node) {
        node.classList.remove('pre');
        node.classList.add('in');
      });
    }, 3800);
  }

  /* ---------- Gallery Filter & Lightbox ---------- */
  function visibleFigures() {
    return $$('#gal figure').filter(function (fig) { return !fig.hidden; });
  }

  function openLightbox(index) {
    var figs = visibleFigures();
    if (!figs.length) return;
    lightboxIndex = (index + figs.length) % figs.length;
    var fig = figs[lightboxIndex];
    var img = $('img', fig);
    var cap = $('figcaption', fig);

    $('#lbImg').src = img.src;
    $('#lbImg').alt = img.alt;
    $('#lbCapText').textContent = cap ? cap.textContent : '';
    $('#lbCount').textContent = (lightboxIndex + 1) + ' / ' + figs.length;

    $('#lb').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#lbX').focus();
  }

  function closeLightbox() {
    $('#lb').hidden = true;
    document.body.style.overflow = '';
    if (lastFocusedFig && typeof lastFocusedFig.focus === 'function') {
      lastFocusedFig.focus();
      lastFocusedFig = null;
    }
  }

  function initGallery() {
    var gal = $('#gal');
    var viewAllBtn = $('#viewAllGalleryBtn');

    function applyFilter(filter) {
      $$('.chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.f === filter)); });
      if (gal) gal.classList.toggle('is-filtered', filter !== 'all');
      $$('#gal figure').forEach(function (fig) {
        var cats = (fig.dataset.cat || '').split(' ');
        fig.hidden = !(filter === 'all' || cats.indexOf(filter) > -1);
      });
    }

    $$('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        applyFilter(chip.dataset.f);
      });
    });

    if (viewAllBtn) {
      viewAllBtn.addEventListener('click', function () {
        applyFilter('all');
        if (gal) {
          var first = $('figure', gal);
          if (first) {
            lastFocusedFig = first;
            openLightbox(0);
          }
        }
      });
    }

    if (gal) {
      gal.addEventListener('click', function (e) {
        var fig = e.target.closest('figure');
        if (!fig) return;
        lastFocusedFig = fig;
        openLightbox(visibleFigures().indexOf(fig));
      });
      gal.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          var fig = e.target.closest('figure');
          if (!fig) return;
          e.preventDefault();
          lastFocusedFig = fig;
          openLightbox(visibleFigures().indexOf(fig));
        }
      });
    }

    $('#lbX').addEventListener('click', closeLightbox);
    $('#lbP').addEventListener('click', function () { openLightbox(lightboxIndex - 1); });
    $('#lbN').addEventListener('click', function () { openLightbox(lightboxIndex + 1); });
    $('#lb').addEventListener('click', function (e) {
      if (e.target === e.currentTarget) closeLightbox();
    });

    document.addEventListener('keydown', function (e) {
      if ($('#lb').hidden) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') openLightbox(lightboxIndex - 1);
      if (e.key === 'ArrowRight') openLightbox(lightboxIndex + 1);
    });
  }

  /* ---------- Interactive Finish Picker & Custom Image Upload ---------- */
  var customDesignState = {
    colorHex: '#1d4ed8',
    finishName: 'Royal blue gloss',
    imageDataUrl: null,
    imageName: null,
    tintPercent: 28
  };

  function initFinishPicker() {
    var cab = $('#cab');
    var swName = $('#swName');
    var customColorInput = $('#customColorInput');
    var customColorDot = $('#customColorDot');
    var customColorWrap = customColorInput ? customColorInput.closest('.sw-custom') : null;
    var imgInput = $('#customImgInput');
    var uploadBtn = $('#uploadImgBtn');
    var resetBtn = $('#resetImgBtn');
    var previewBox = $('#customPreview');
    var previewImg = $('#customPreviewImg');
    var previewTint = $('#customPreviewTint');
    var previewBadge = $('#customPreviewBadge');
    var tintControl = $('#tintControl');
    var tintRange = $('#tintRange');
    var tintVal = $('#tintVal');
    var customNoteInput = $('#customNoteInput');
    var sendBtn = $('#sendCustomEnqBtn');

    function syncPreviewTint() {
      if (!previewTint) return;
      previewTint.style.backgroundColor = customDesignState.colorHex;
      previewTint.style.opacity = String((customDesignState.tintPercent || 0) / 100);
      if (previewBadge) {
        previewBadge.textContent = customDesignState.finishName + ' (' + customDesignState.tintPercent + '% tint)';
      }
    }

    function applyColor(hex, name, cut, trim, isCustom) {
      customDesignState.colorHex = hex;
      customDesignState.finishName = name;
      if (cab) {
        cab.style.setProperty('--finish', hex);
        cab.style.setProperty('--cut-fill', cut || 'rgba(18, 6, 14, 0.65)');
        cab.style.setProperty('--trim-stroke', trim || 'rgba(255, 255, 255, 0.3)');
      }
      if (swName) swName.textContent = name;
      if (customColorWrap) customColorWrap.classList.toggle('is-active', Boolean(isCustom));
      syncPreviewTint();
    }

    $$('#sw button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#sw button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
        applyColor(btn.dataset.c, btn.dataset.n, btn.dataset.cut, btn.dataset.trim, false);
      });
    });

    if (customColorInput) {
      customColorInput.addEventListener('input', function () {
        var hex = customColorInput.value;
        $$('#sw button').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        if (customColorDot) customColorDot.style.background = hex;
        applyColor(hex, 'Custom colour (' + hex.toUpperCase() + ')', 'rgba(15, 23, 42, 0.72)', 'rgba(255, 255, 255, 0.28)', true);
      });
    }

    if (uploadBtn && imgInput) {
      uploadBtn.addEventListener('click', function () {
        imgInput.click();
      });

      imgInput.addEventListener('change', function () {
        var file = imgInput.files && imgInput.files[0];
        if (!file) return;
        if (!file.type || file.type.indexOf('image/') !== 0) {
          toast('Please select a valid image file (JPG, PNG, WEBP).');
          return;
        }
        var reader = new FileReader();
        reader.onload = function (ev) {
          customDesignState.imageDataUrl = ev.target.result;
          customDesignState.imageName = file.name;
          if (previewImg) previewImg.src = customDesignState.imageDataUrl;
          if (previewBox) previewBox.hidden = false;
          if (cab) cab.hidden = true;
          if (resetBtn) resetBtn.hidden = false;
          if (tintControl) tintControl.hidden = false;
          syncPreviewTint();
          toast('Image uploaded! Pick a finish or adjust tint to customise.');
        };
        reader.readAsDataURL(file);
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        customDesignState.imageDataUrl = null;
        customDesignState.imageName = null;
        if (imgInput) imgInput.value = '';
        if (previewBox) previewBox.hidden = true;
        if (cab) cab.hidden = false;
        resetBtn.hidden = true;
        if (tintControl) tintControl.hidden = true;
      });
    }

    if (tintRange) {
      tintRange.addEventListener('input', function () {
        customDesignState.tintPercent = Number(tintRange.value) || 0;
        if (tintVal) tintVal.textContent = customDesignState.tintPercent + '%';
        syncPreviewTint();
      });
    }

    if (sendBtn) {
      sendBtn.addEventListener('click', function () {
        var noteEl = $('#eNote');
        var attachBox = $('#enqAttach');
        var attachImg = $('#enqAttachImg');
        var attachName = $('#enqAttachName');
        var attachFinish = $('#enqAttachFinish');

        var parts = ['Customised Finish: ' + customDesignState.finishName + ' (' + customDesignState.colorHex + ')'];
        if (customDesignState.imageName) {
          parts.push('Reference Image: ' + customDesignState.imageName + ' (Tint: ' + customDesignState.tintPercent + '%)');
        }
        if (customNoteInput && customNoteInput.value.trim()) {
          parts.push('Notes: ' + customNoteInput.value.trim());
        }

        if (noteEl) noteEl.value = parts.join('\n');

        if (attachBox) {
          if (customDesignState.imageDataUrl) {
            if (attachImg) attachImg.src = customDesignState.imageDataUrl;
            if (attachName) attachName.textContent = customDesignState.imageName || 'Uploaded image';
            if (attachFinish) attachFinish.textContent = customDesignState.finishName + ' · ' + customDesignState.tintPercent + '% tint';
            attachBox.hidden = false;
          } else {
            attachBox.hidden = true;
          }
        }

        var enqSection = document.getElementById('enquire');
        if (enqSection) enqSection.scrollIntoView({ behavior: 'smooth' });
        var nameInput = $('#eName');
        if (nameInput) setTimeout(function () { nameInput.focus(); }, 450);
        toast('Customisation added to your enquiry below!');
      });
    }

    var attachRemove = $('#enqAttachRemove');
    if (attachRemove) {
      attachRemove.addEventListener('click', function () {
        var attachBox = $('#enqAttach');
        if (attachBox) attachBox.hidden = true;
        customDesignState.imageDataUrl = null;
        customDesignState.imageName = null;
      });
    }

    syncPreviewTint();
  }

  /* ---------- Password Show/Hide & Strength ---------- */
  function initAuthForms() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-toggle]');
      if (!btn) return;
      var input = document.getElementById(btn.dataset.toggle);
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });

    var rPass = $('#rPass');
    if (rPass) {
      rPass.addEventListener('input', function () {
        var val = rPass.value;
        var score = 0;
        if (val.length >= 8) score++;
        if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
        if (/\d/.test(val)) score++;
        if (/[^A-Za-z0-9]/.test(val)) score++;

        var bar = $('#strBar');
        var label = $('#strLabel');
        bar.style.width = (val ? score * 25 : 0) + '%';
        bar.style.background = score < 2 ? 'var(--crit)' : score < 4 ? 'var(--warn)' : 'var(--good)';
        var names = ['', 'Weak', 'Fair', 'Good', 'Strong'];
        label.textContent = val ? names[score] : '';
      });
    }

    var regForm = $('#regForm');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = $('#rName').value.trim();
        var email = $('#rEmail').value.trim().toLowerCase();
        var pass = $('#rPass').value;
        var valid = true;

        setError('rNameE', name.length < 2 ? (valid = false, 'Enter your full name.') : '');
        setError('rEmailE', !EMAIL_RE.test(email) ? (valid = false, 'Enter a valid email address.') : '');
        setError('rPassE', pass.length < 8 ? (valid = false, 'Use at least 8 characters.') : '');
        if (!valid) return;

        global.MTSApi.register(name, email, pass)
          .then(function (sess) {
            toast('Account created. Welcome, ' + sess.name.split(' ')[0] + '.');
            regForm.reset();
            $('#strBar').style.width = '0%';
            $('#strLabel').textContent = '';
            global.location.hash = '#dashboard';
            route();
          })
          .catch(function (err) {
            setError(err.field === 'email' ? 'rEmailE' : 'rPassE', err.message);
          });
      });
    }

    var loginForm = $('#loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = $('#lEmail').value.trim().toLowerCase();
        var pass = $('#lPass').value;
        var valid = true;

        setError('lEmailE', !EMAIL_RE.test(email) ? (valid = false, 'Enter a valid email address.') : '');
        setError('lPassE', !pass ? (valid = false, 'Enter your password.') : '');
        if (!valid) return;

        global.MTSApi.login(email, pass)
          .then(function () {
            toast('Logged in.');
            loginForm.reset();
            global.location.hash = '#dashboard';
            route();
          })
          .catch(function (err) {
            setError(err.field === 'password' ? 'lPassE' : 'lEmailE', err.message);
          });
      });
    }

    var demoBtn = $('#demoBtn');
    if (demoBtn) {
      demoBtn.addEventListener('click', function () {
        global.MTSApi.loginSample().then(function () {
          global.location.hash = '#dashboard';
          route();
        });
      });
    }
  }

  /* ---------- Enquiry Form ---------- */
  function initEnquiryForm() {
    var form = $('#enqForm');
    if (!form) return;

    var enqUploadBtn = $('#enqUploadBtn');
    var enqImgInput = $('#enqImgInput');
    if (enqUploadBtn && enqImgInput) {
      enqUploadBtn.addEventListener('click', function () {
        enqImgInput.click();
      });
      enqImgInput.addEventListener('change', function () {
        var file = enqImgInput.files && enqImgInput.files[0];
        if (!file) return;
        if (!file.type || file.type.indexOf('image/') !== 0) {
          toast('Please select a valid image file (JPG, PNG, WEBP).');
          return;
        }
        var reader = new FileReader();
        reader.onload = function (ev) {
          customDesignState.imageDataUrl = ev.target.result;
          customDesignState.imageName = file.name;
          var attachBox = $('#enqAttach');
          var attachImg = $('#enqAttachImg');
          var attachName = $('#enqAttachName');
          var attachFinish = $('#enqAttachFinish');
          if (attachImg) attachImg.src = customDesignState.imageDataUrl;
          if (attachName) attachName.textContent = customDesignState.imageName;
          if (attachFinish) attachFinish.textContent = customDesignState.finishName;
          if (attachBox) attachBox.hidden = false;
          toast('Reference image attached!');
        };
        reader.readAsDataURL(file);
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#eName').value.trim();
      var phone = $('#ePhone').value.trim();
      var digits = phone.replace(/\D/g, '');
      var type = $('#eType').value;
      var area = $('#eArea').value.trim();
      var note = $('#eNote').value.trim();
      var valid = true;

      setError('eNameE', name.length < 2 ? (valid = false, 'Enter your name.') : '');
      setError('ePhoneE', digits.length < 10 ? (valid = false, 'Enter a valid 10-digit phone number.') : '');
      setError('eAreaE', area && !/^\d+(\.\d+)?$/.test(area) ? (valid = false, 'Enter area as a number in sq ft.') : '');
      if (!valid) return;

      var btn = $('#enqSubmit');
      btn.disabled = true;

      var cfg = global.MTS_CONFIG || {};
      var waNum = (cfg.contact && (cfg.contact.whatsapp || cfg.contact.phone) ? (cfg.contact.whatsapp || cfg.contact.phone) : '917305111646').replace(/\D/g, '');
      var hasImage = Boolean(customDesignState.imageName);
      var lines = [
        'Hello MTS Interior Designer, new consultation enquiry:',
        'Name: ' + name,
        'Phone: ' + phone,
        'Requirement: ' + type
      ];
      if (area) lines.push('Area: ' + area + ' sq ft');
      if (note) lines.push('Details: ' + note);
      if (hasImage) lines.push('Reference Image: ' + customDesignState.imageName + ' (attaching in chat)');

      var waUrl = 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(lines.join('\n'));
      global.open(waUrl, '_blank', 'noopener');

      global.MTSApi.submitEnquiry({
        name: name,
        phone: phone,
        need: type,
        areaSqFt: area ? Number(area) : null,
        details: note,
        customFinish: customDesignState.finishName,
        customColorHex: customDesignState.colorHex,
        referenceImageName: customDesignState.imageName || null
      }).then(function () {
        var msg = hasImage
          ? 'WhatsApp opened with your enquiry! Please attach your uploaded image (' + customDesignState.imageName + ') in the WhatsApp chat.'
          : 'WhatsApp opened with your enquiry details. Tap Send in WhatsApp to complete.';
        $('#enqStatus').textContent = msg;
        toast('Opening WhatsApp enquiry...');
        form.reset();
        var attachBox = $('#enqAttach');
        if (attachBox) attachBox.hidden = true;
        customDesignState.imageDataUrl = null;
        customDesignState.imageName = null;
        if (enqImgInput) enqImgInput.value = '';
      }).catch(function (err) {
        toast(err.message || 'Could not submit enquiry.');
      }).finally(function () {
        btn.disabled = false;
      });
    });
  }

  /* ---------- Dashboard ---------- */
  function animateCount(selector, target, suffix, prefix, decimals) {
    var node = $(selector);
    if (!node) return;
    var dec = decimals || 0;
    var pre = prefix || '';
    var suf = suffix || '';
    var reduced = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      node.textContent = pre + Number(target).toFixed(dec) + suf;
      return;
    }

    var start = performance.now();
    function step(now) {
      var progress = Math.min(1, (now - start) / 780);
      var eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = pre + (target * eased).toFixed(dec) + suf;
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function drawChart(areas) {
    var svg = $('#chart');
    if (!svg || !areas) return;

    var W = 520, H = 250, L = 34, B = 34, T = 14;
    var ih = H - B - T;
    var peak = areas.reduce(function (m, a) { return Math.max(m, a.plan, a.spent); }, 0);
    var max = Math.max(6, Math.ceil(peak / 2) * 2);
    var stepVal = Math.max(2, Math.round(max / 3));
    var bw = (W - L - 8) / areas.length;
    var markup = '';

    for (var v = 0; v <= max; v += stepVal) {
      var y = T + ih - (ih * v) / max;
      markup += '<line class="g" x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"/>';
      markup += '<text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + v + '</text>';
    }

    areas.forEach(function (area, i) {
      var x = L + i * bw + bw * 0.14;
      var w = bw * 0.34;
      var hp = (ih * area.plan) / max;
      var hs = (ih * area.spent) / max;
      markup += '<rect class="p" x="' + x + '" y="' + (T + ih - hp) + '" width="' + w + '" height="' + hp + '" rx="3"><title>' + area.name + ' planned: ' + area.plan + ' L</title></rect>';
      markup += '<rect class="b" x="' + (x + w + 3) + '" y="' + (T + ih - hs) + '" width="' + w + '" height="' + hs + '" rx="3" style="animation-delay:' + (i * 75) + 'ms"><title>' + area.name + ' spent: ' + area.spent + ' L</title></rect>';
      markup += '<text x="' + (x + w) + '" y="' + (H - 12) + '" text-anchor="middle">' + area.name + '</text>';
    });

    svg.innerHTML = markup;
  }

  function renderFinishes(data) {
    var list = $('#matList');
    if (!list) return;
    list.innerHTML = '';

    data.finishes.forEach(function (item) {
      var li = el('li');
      var left = el('div', { style: 'display:flex;gap:0.8rem;align-items:center;min-width:0' });
      var swatch = el('span', { className: 'swatch' });
      swatch.style.background = item.color;
      var textWrap = el('div', { style: 'min-width:0' }, item.name);
      textWrap.appendChild(el('small', null, item.detail));
      left.appendChild(swatch);
      left.appendChild(textWrap);
      li.appendChild(left);

      if (item.status === 'Approved') {
        li.appendChild(el('span', { className: 'pill good' }, 'Approved'));
      } else {
        var btn = el('button', { className: 'btn sm primary', type: 'button', 'data-approve': item.id }, 'Approve');
        li.appendChild(btn);
      }
      list.appendChild(li);
    });

    var waiting = data.finishes.filter(function (f) { return f.status !== 'Approved'; }).length;
    $('#matCount').textContent = waiting + ' awaiting approval';
    animateCount('#k4', waiting, '');
  }

  function renderProjects(data) {
    var wrap = $('#projList');
    if (!wrap) return;
    wrap.innerHTML = '';

    data.projects.forEach(function (proj) {
      var row = el('div', { className: 'proj' });
      var img = el('img', { src: proj.img, alt: proj.name, width: '84', height: '84' });
      var body = el('div');

      var top = el('div', { className: 'top2' });
      top.appendChild(el('b', null, proj.name));
      top.appendChild(el('span', { className: 'pill ' + proj.tone }, proj.status));

      var meta = el(
        'div',
        { className: 'mono', style: 'margin-top:0.35rem' },
        '₹' + proj.spentUnits + ' L of ₹' + proj.budgetUnits + ' L · stage ' + (proj.stageIndex + 1) + ' of ' + data.stages.length + ': ' + data.stages[proj.stageIndex]
      );

      var bar = el('div', { className: 'bar' });
      bar.appendChild(el('i', { 'data-w': String(proj.progressPct) }));

      var stages = el('div', { className: 'stages' });
      data.stages.forEach(function (st, idx) {
        var step = el('div', { className: 'stage-step' + (idx <= proj.stageIndex ? ' on' : '') });
        step.appendChild(el('span'));
        step.appendChild(el('small', null, st));
        stages.appendChild(step);
      });

      body.appendChild(top);
      body.appendChild(meta);
      body.appendChild(bar);
      body.appendChild(stages);
      row.appendChild(img);
      row.appendChild(body);
      wrap.appendChild(row);
    });
  }

  function renderVisits(data) {
    var tbody = $('#visitBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    data.visits.forEach(function (v) {
      var tr = el('tr');
      tr.appendChild(el('td', null, v.date));
      tr.appendChild(el('td', null, v.purpose));
      tr.appendChild(el('td', null, v.project));
      var tdStatus = el('td');
      var tone = v.status === 'Confirmed' ? 'good' : v.status === 'Requested' ? 'warn' : 'acc';
      tdStatus.appendChild(el('span', { className: 'pill ' + tone }, v.status));
      tr.appendChild(tdStatus);
      tbody.appendChild(tr);
    });
  }

  function renderNextUp(data) {
    var list = $('#nextList');
    if (!list) return;
    list.innerHTML = '';

    var waiting = data.finishes.filter(function (f) { return f.status !== 'Approved'; }).length;
    var items = [{ title: 'Approve ' + waiting + ' finish' + (waiting === 1 ? '' : 'es'), when: waiting + ' waiting', tone: waiting ? 'warn' : 'good', label: waiting ? 'Action' : 'Done' }]
      .concat(data.nextUp || []);

    items.forEach(function (item) {
      var li = el('li');
      var left = el('div', null, item.title);
      left.appendChild(el('small', null, item.when));
      li.appendChild(left);
      li.appendChild(el('span', { className: 'pill ' + item.tone }, item.label));
      list.appendChild(li);
    });
  }

  function showDashView(view) {
    currentView = view;
    $$('[data-pane]').forEach(function (pane) {
      pane.hidden = pane.dataset.pane !== view;
    });
    $$('.side-nav [data-view]').forEach(function (btn) {
      btn.setAttribute('aria-current', String(btn.dataset.view === view));
    });
    if (view === 'projects') {
      setTimeout(function () {
        $$('.bar i').forEach(function (bar) { bar.style.width = bar.dataset.w + '%'; });
      }, 60);
    }
    if (view === 'overview' && dashState) {
      drawChart(dashState.areas);
    }
  }

  function loadDashboard() {
    var sess = global.MTSApi.getSession();
    if (!sess) return;
    $('#hello').textContent = 'Hello, ' + sess.name.split(' ')[0];

    global.MTSApi.getDashboardData().then(function (data) {
      dashState = data;
      $('#dashBadge').textContent = data.isSample ? 'Client dashboard · sample data' : 'Client dashboard';

      var totalSpent = data.projects.reduce(function (sum, p) { return sum + p.spentUnits; }, 0);
      var avgProgress = Math.round(data.projects.reduce(function (sum, p) { return sum + p.progressPct; }, 0) / data.projects.length);
      var pending = data.finishes.filter(function (f) { return f.status !== 'Approved'; }).length;

      animateCount('#k1', data.projects.length, '');
      animateCount('#k2', avgProgress, '%');
      animateCount('#k3', totalSpent, ' L', '₹', 1);
      animateCount('#k4', pending, '');

      drawChart(data.areas);
      renderNextUp(data);
      renderProjects(data);
      renderFinishes(data);
      renderVisits(data);
      showDashView(currentView);
    });
  }

  function initDashboard() {
    $$('.side-nav [data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showDashView(btn.dataset.view);
      });
    });

    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-approve]');
      if (!btn || !dashState) return;
      var finishId = btn.dataset.approve;
      btn.disabled = true;

      global.MTSApi.approveFinish(finishId).then(function () {
        var target = dashState.finishes.filter(function (f) { return f.id === finishId; })[0];
        if (target) target.status = 'Approved';
        renderFinishes(dashState);
        renderNextUp(dashState);
        toast((target ? target.name : 'Finish') + ' approved.' + (dashState.isSample ? ' (Sample data)' : ''));
      }).catch(function () {
        btn.disabled = false;
        toast('Could not update finish approval.');
      });
    });

    var logoutBtn = $('#logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        global.MTSApi.logout().then(function () {
          currentView = 'overview';
          toast('Logged out.');
          global.location.hash = '#home';
          route();
        });
      });
    }
  }

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var yr = $('#yr');
    if (yr) yr.textContent = String(new Date().getFullYear());

    initContact();
    initTheme();
    initNavigation();
    initHeroCarousel();
    initCarousels();
    initGallery();
    initFinishPicker();
    initGuides();
    initFloatingActions();
    initAuthForms();
    initEnquiryForm();
    initDashboard();
    route();
  });
})(window);
