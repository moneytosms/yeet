(() => {
  'use strict';

  const VERSION = '1.2.2';
  const RELEASE_BASE = `https://github.com/moneytosms/yeet/releases/download/v${VERSION}/`;
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const portraitQuery = window.matchMedia('(orientation: portrait)');

  const CLASSES = {
    trooper: {
      name: 'Trooper',
      line: 'Good at everything, best at parties.',
      abilityName: 'Party bomb',
      abilityDesc: 'Throws everyone nearby into the air, you too.',
      abilityImg: 'media/ability-trooper.webp',
      abilityAlt: 'Party bomb disco grenade',
      poster: 'media/trooper-poster.webp',
      video: 'media/trooper.mp4',
    },
    scout: {
      name: 'Scout',
      line: 'Never where you just aimed.',
      abilityName: 'Double dash',
      abilityDesc: 'Two quick bursts of speed, in the air or on the ground.',
      abilityImg: 'media/ability-scout.webp',
      abilityAlt: 'Scout mid-dash',
      poster: 'media/scout-poster.webp',
      video: 'media/scout.mp4',
    },
    sniper: {
      name: 'Sniper',
      line: 'One long look, one loud bang.',
      abilityName: 'Decoy',
      abilityDesc: 'A running copy of you that pops in the face of whoever shoots it.',
      abilityImg: 'media/ability-sniper.webp',
      abilityAlt: 'Potted-bush decoy copy',
      poster: 'media/sniper-poster.webp',
      video: 'media/sniper.mp4',
    },
    heavy: {
      name: 'Heavy',
      line: 'A slow wall with a loud gun.',
      abilityName: 'Shield wall',
      abilityDesc: 'Drops a wall that stops enemy shots.',
      abilityImg: 'media/ability-heavy.webp',
      abilityAlt: 'Appliance shield wall',
      poster: 'media/heavy-poster.webp',
      video: 'media/heavy.mp4',
    },
    engineer: {
      name: 'Engineer',
      line: 'Lets the furniture do the shooting.',
      abilityName: 'Turret',
      abilityDesc: 'Builds a small gun that watches your back.',
      abilityImg: 'media/ability-engineer.webp',
      abilityAlt: 'Toaster turret on a stool',
      poster: 'media/engineer-poster.webp',
      video: 'media/engineer.mp4',
    },
    medic: {
      name: 'Medic',
      line: 'Patches friends, bothers everyone else.',
      abilityName: 'Heal field',
      abilityDesc: 'Heals you and your team inside the ring.',
      abilityImg: 'media/ability-medic.webp',
      abilityAlt: 'Med kit inside a heal ring',
      poster: 'media/medic-poster.webp',
      video: 'media/medic.mp4',
    },
  };

  /* 1. Hero video and slam timing */
  function initHero() {
    const hero = document.querySelector('.hero');
    const video = document.getElementById('hero-video');
    if (!hero || !video) return;

    const SLAM_TIME = 0.85;
    let slammed = false;
    let fallbackTimer = null;
    let rafId = null;

    function triggerSlam() {
      if (slammed) return;
      slammed = true;
      clearTimeout(fallbackTimer);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      hero.classList.remove('is-armed');
      hero.classList.add('is-slammed');
    }

    function showStill() {
      video.pause();
      video.removeAttribute('src');
      video.load();
      hero.classList.remove('has-video', 'is-armed');
      slammed = true;
      clearTimeout(fallbackTimer);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    if (reducedMotionQuery.matches) {
      showStill();
      return;
    }

    const isPortrait = portraitQuery.matches;
    video.poster = isPortrait ? 'media/hero-tall-first.webp' : 'media/hero-first.webp';
    video.src = isPortrait ? 'media/hero-tall.mp4' : 'media/hero.mp4';
    video.loop = false;

    hero.classList.add('is-armed');

    video.addEventListener('playing', () => {
      hero.classList.add('has-video');
    }, { once: true });

    function watchTime() {
      if (slammed) return;
      if (video.currentTime >= SLAM_TIME) {
        triggerSlam();
        return;
      }
      rafId = requestAnimationFrame(watchTime);
    }

    video.addEventListener('timeupdate', () => {
      if (!slammed && video.currentTime >= SLAM_TIME) triggerSlam();
    });

    video.addEventListener('ended', () => {
      if (!slammed) triggerSlam();
    });

    video.addEventListener('error', () => {
      showStill();
    });

    const playPromise = video.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (!slammed) rafId = requestAnimationFrame(watchTime);
        })
        .catch(() => {
          showStill();
        });
    } else {
      rafId = requestAnimationFrame(watchTime);
    }

    fallbackTimer = setTimeout(triggerSlam, 2200);

    reducedMotionQuery.addEventListener('change', (e) => {
      if (e.matches) showStill();
    });
  }

  /* 2 & 6. Framed sound video players (Trailer, Evolution) */
  function initVideoPlayers() {
    for (const frame of document.querySelectorAll('[data-video-player]')) {
      const btn = frame.querySelector('.player-poster-btn');
      const src = frame.dataset.src;
      const title = frame.dataset.title || 'Video';
      if (!btn || !src) continue;

      btn.addEventListener('click', () => {
        const video = document.createElement('video');
        video.src = src;
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.setAttribute('aria-label', title);
        frame.replaceChildren(video);
        video.focus();
        video.play().catch(() => {});
      });
    }
  }

  /* 3. The Cast: physics playground + class panel */
  function initCast() {
    const stage = document.getElementById('cast-stage');
    const panel = document.getElementById('cast-panel');
    const castVideo = document.getElementById('cast-video');
    const castName = document.getElementById('cast-name');
    const castLine = document.getElementById('cast-line');
    const abilityImg = document.getElementById('cast-ability-img');
    const abilityName = document.getElementById('cast-ability-name');
    const abilityDesc = document.getElementById('cast-ability-desc');
    const recordEl = document.getElementById('throw-record');
    const recordVal = document.getElementById('throw-record-val');

    if (!stage || !panel || !castVideo) return;

    const buttons = Array.from(stage.querySelectorAll('.fighter'));
    const keys = buttons.map((b) => b.dataset.class);
    let selectedKey = 'trooper';
    let stageVisible = false;
    let castClipLoaded = false;
    let longestThrow = 0;
    let hasThrown = false;
    let rafId = null;
    let lastTs = 0;

    let stageW = stage.clientWidth;
    let stageH = stage.clientHeight;
    const groundOffset = stage.querySelector('.stage-ground').offsetHeight;
    const GRAVITY = 2600;
    let dropped = false;

    const fighters = buttons.map((el, index) => ({
      el,
      key: el.dataset.class,
      index,
      w: el.offsetWidth || 120,
      h: el.offsetHeight || 150,
      homeX: 0,
      x: 0,
      y: 0, // vertical offset upward from ground line (0 = standing on ground)
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      scaleX: 1,
      scaleY: 1,
      squashVel: 0,
      state: 'idle', // idle | dragging | airborne | stunned | recovering | walking
      timer: 0,
      walkPhase: 0,
      travel: 0,
      measureActive: false,
      pointerId: null,
      grabOffsetX: 0,
      grabOffsetY: 0,
      downClientX: 0,
      downClientY: 0,
      moved: false,
      samples: [],
    }));

    for (const f of fighters) {
      f.shadow = document.createElement('span');
      f.shadow.className = 'fighter-shadow';
      stage.querySelector('.stage-ground').after(f.shadow);
    }

    function layoutHomes(snapAll) {
      stageW = stage.clientWidth;
      stageH = stage.clientHeight;
      const sampleW = buttons[0].offsetWidth || 120;
      const n = fighters.length;
      const gap = Math.max(0, (stageW - n * sampleW) / (n + 1));

      for (let i = 0; i < n; i++) {
        const f = fighters[i];
        f.w = f.el.offsetWidth || sampleW;
        f.h = f.el.offsetHeight || f.w * 1.25;
        if (n * f.w > stageW) {
          const span = Math.max(0, stageW - f.w);
          f.homeX = (span * i) / (n - 1);
        } else {
          f.homeX = gap + i * (f.w + gap);
        }

        if (snapAll || f.state === 'idle') {
          f.x = f.homeX;
          f.y = 0;
          f.angle = 0;
          f.scaleX = 1;
          f.scaleY = 1;
          renderFighter(f);
        }
      }
    }

    function renderFighter(f) {
      // Translate from bottom-left home origin (y goes negative for upward CSS translate)
      const tx = f.x;
      const ty = -f.y;
      renderShadow(f);
      f.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${f.angle.toFixed(1)}deg) scale(${f.scaleX.toFixed(3)}, ${f.scaleY.toFixed(3)})`;
    }

    function renderShadow(f) {
      const size = Math.max(0.25, 0.72 - f.y / (f.h * 3));
      f.shadow.style.transform = `translate3d(${f.x.toFixed(1)}px, 0, 0) scale(${size.toFixed(3)})`;
      f.shadow.style.width = `${f.w}px`;
    }

    // Whoever is in the way of a throw goes flying too.
    function bowl(f) {
      if (!f.measureActive || Math.abs(f.vx) < 380 || f.y > f.h * 0.6) return;
      for (const g of fighters) {
        if (g.state !== 'idle' || Math.abs(g.x - f.x) > f.w * 0.42 || Math.sign(g.x - f.x) !== Math.sign(f.vx)) continue;
        g.state = 'airborne';
        g.vx = f.vx * 0.6;
        g.vy = 520 + Math.abs(f.vx) * 0.25;
        g.angVel = f.vx * 0.4;
        f.vx *= 0.72;
      }
    }

    function recordDistance(meters) {
      if (meters < 0.8) return;
      if (!hasThrown) {
        hasThrown = true;
        recordEl.hidden = false;
      }
      if (meters > longestThrow) {
        longestThrow = meters;
        recordVal.textContent = `${longestThrow.toFixed(1)} m`;
        recordEl.classList.remove('is-pop');
        void recordEl.offsetWidth;
        recordEl.classList.add('is-pop');
      }
    }

    function syncCastVideo() {
      if (!stageVisible || reducedMotionQuery.matches) {
        castVideo.pause();
        return;
      }
      if (!castClipLoaded) {
        castClipLoaded = true;
        castVideo.src = CLASSES[selectedKey].video;
      }
      castVideo.play().catch(() => {});
    }

    function selectClass(key, fromUser) {
      if (!CLASSES[key]) return;
      const changed = key !== selectedKey;
      selectedKey = key;

      for (const f of fighters) {
        const active = f.key === key;
        f.el.classList.toggle('is-selected', active);
        f.shadow.classList.toggle('is-selected', active);
        f.el.setAttribute('aria-pressed', active ? 'true' : 'false');
      }

      const data = CLASSES[key];
      castName.textContent = data.name;
      castLine.textContent = data.line;
      abilityImg.src = data.abilityImg;
      abilityImg.alt = data.abilityAlt;
      abilityName.textContent = data.abilityName;
      abilityDesc.textContent = data.abilityDesc;

      castVideo.poster = data.poster;
      castVideo.dataset.src = data.video;
      castVideo.setAttribute('aria-label', `${data.name} gameplay clip`);

      if (castClipLoaded && changed) {
        castVideo.src = data.video;
        if (stageVisible && !reducedMotionQuery.matches) {
          castVideo.play().catch(() => {});
        }
      } else if (stageVisible && !reducedMotionQuery.matches) {
        syncCastVideo();
      }

      if (fromUser && changed && !reducedMotionQuery.matches) {
        panel.classList.remove('is-swap');
        void panel.offsetWidth;
        panel.classList.add('is-swap');
      }
    }

    // First time in view they fall in, one after the other.
    function dropIn() {
      dropped = true;
      for (const f of fighters) {
        f.state = 'airborne';
        f.y = stageH + f.h * (0.3 + ((f.index * 5) % 6) * 0.45);
        f.angle = (f.index % 2 ? 1 : -1) * 14;
        renderFighter(f);
      }
    }

    function isAnyActive() {
      return fighters.some((f) => f.state !== 'idle' || Math.abs(f.scaleX - 1) > 0.005);
    }

    function ensureLoop() {
      if (rafId || !stageVisible || reducedMotionQuery.matches) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(step);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function step(ts) {
      rafId = null;
      if (!stageVisible || reducedMotionQuery.matches) return;

      const dt = Math.min(0.033, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const maxX = Math.max(0, stageW - fighters[0].w);
      const maxY = stageH + fighters[0].h * 0.6;
      const pxPerMeter = Math.max(40, (fighters[0].h || 140) / 1.8);

      for (const f of fighters) {
        const localMaxX = Math.max(0, stageW - f.w);

        // Squash-and-stretch spring back to (1, 1)
        const sErr = 1 - f.scaleY;
        f.squashVel = (f.squashVel + sErr * 280 * dt) * Math.pow(0.08, dt);
        f.scaleY += f.squashVel * dt;
        if (Math.abs(1 - f.scaleY) < 0.003 && Math.abs(f.squashVel) < 0.01) {
          f.scaleY = 1;
          f.scaleX = 1;
          f.squashVel = 0;
        } else {
          f.scaleX = 1 / Math.max(0.65, Math.min(1.38, f.scaleY));
        }

        if (f.state === 'dragging') {
          f.angle *= Math.pow(0.01, dt);
          renderFighter(f);
          continue;
        }

        if (f.state === 'airborne') {
          f.vy -= GRAVITY * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.angle += f.angVel * dt;
          bowl(f);

          // Air resistance
          f.vx *= Math.pow(0.72, dt);

          // Bounces off the walls count
          if (f.measureActive) {
            f.travel += Math.abs(f.vx * dt);
          }

          // Side walls
          if (f.x < 0) {
            f.x = 0;
            f.vx = Math.abs(f.vx) * 0.56;
            f.angVel = -f.angVel * 0.6 + f.vy * 0.08;
            f.scaleY = 1.18;
            f.squashVel = -1.2;
          } else if (f.x > localMaxX) {
            f.x = localMaxX;
            f.vx = -Math.abs(f.vx) * 0.56;
            f.angVel = -f.angVel * 0.6 - f.vy * 0.08;
            f.scaleY = 1.18;
            f.squashVel = -1.2;
          }

          // Ceiling
          if (f.y > maxY && f.vy > 0) {
            f.y = maxY;
            f.vy = -Math.abs(f.vy) * 0.45;
          }

          // Ground bounce
          if (f.y <= 0) {
            const impact = Math.abs(f.vy);
            f.y = 0;

            if (impact > 240) {
              f.vy = impact * 0.44;
              f.vx *= 0.78;
              f.angVel *= 0.72;
              const squashAmt = Math.min(0.32, impact / 2200);
              f.scaleY = 1 - squashAmt;
              f.squashVel = squashAmt * 9;
            } else {
              f.vy = 0;
              f.vx *= 0.72;
              f.angVel *= 0.5;
              f.scaleY = 0.86;
              f.squashVel = 2.6;

              if (Math.abs(f.vx) < 35) {
                f.vx = 0;
                f.angVel = 0;
                if (f.measureActive) {
                  f.measureActive = false;
                  recordDistance(f.travel / pxPerMeter);
                }
                f.state = 'stunned';
                f.timer = 0.36;
              }
            }
          }

          renderFighter(f);
          continue;
        }

        if (f.state === 'stunned') {
          f.timer -= dt;
          if (f.timer <= 0) {
            f.state = 'recovering';
            f.timer = 0.34;
            f.vy = 260;
          }
          renderFighter(f);
          continue;
        }

        if (f.state === 'recovering') {
          f.timer -= dt;
          f.vy -= GRAVITY * 0.75 * dt;
          f.y = Math.max(0, f.y + f.vy * dt);
          // Shortest angle back to upright
          const norm = ((f.angle + 180) % 360 + 360) % 360 - 180;
          f.angle = norm * Math.pow(0.002, dt);

          if (f.y === 0 && f.timer <= 0) {
            f.angle = 0;
            f.vy = 0;
            f.scaleY = 0.88;
            f.squashVel = 2.2;
            f.state = 'walking';
            f.walkPhase = 0;
          }
          renderFighter(f);
          continue;
        }

        if (f.state === 'walking') {
          const dx = f.homeX - f.x;
          const speed = Math.max(150, maxX * 0.24);
          if (Math.abs(dx) <= speed * dt + 2) {
            f.x = f.homeX;
            f.y = 0;
            f.angle = 0;
            f.state = 'idle';
          } else {
            f.x += Math.sign(dx) * speed * dt;
            f.walkPhase += dt * 15;
            f.y = Math.abs(Math.sin(f.walkPhase)) * 14;
            f.angle = Math.sin(f.walkPhase) * 6;
          }
          renderFighter(f);
          continue;
        }

        renderFighter(f);
      }

      if (isAnyActive()) {
        rafId = requestAnimationFrame(step);
      }
    }

    // Pointer grab & throw handlers
    for (const f of fighters) {
      f.el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;

        if (reducedMotionQuery.matches) {
          selectClass(f.key, true);
          return;
        }

        e.preventDefault();
        f.el.setPointerCapture(e.pointerId);
        f.pointerId = e.pointerId;
        f.state = 'dragging';
        f.el.classList.add('is-dragging');
        f.downClientX = e.clientX;
        f.downClientY = e.clientY;
        f.moved = false;
        f.vx = 0;
        f.vy = 0;
        f.angVel = 0;
        f.measureActive = false;

        const stageRect = stage.getBoundingClientRect();
        const pointerStageX = e.clientX - stageRect.left;
        const pointerStageY = stageRect.bottom - groundOffset - e.clientY;
        f.grabOffsetX = pointerStageX - f.x;
        f.grabOffsetY = pointerStageY - f.y;
        f.samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
        f.scaleY = 1.08;
        f.squashVel = 0.6;
        ensureLoop();
      });

      f.el.addEventListener('pointermove', (e) => {
        if (f.state !== 'dragging' || e.pointerId !== f.pointerId) return;

        const now = performance.now();
        const dist = Math.hypot(e.clientX - f.downClientX, e.clientY - f.downClientY);
        if (dist > 10) f.moved = true;

        const stageRect = stage.getBoundingClientRect();
        const localMaxX = Math.max(0, stageW - f.w);
        const pointerStageX = e.clientX - stageRect.left;
        const pointerStageY = stageRect.bottom - groundOffset - e.clientY;

        f.x = Math.max(-24, Math.min(localMaxX + 24, pointerStageX - f.grabOffsetX));
        f.y = Math.max(0, Math.min(stageH + 140, pointerStageY - f.grabOffsetY));

        f.samples.push({ x: e.clientX, y: e.clientY, t: now });
        const cutoff = now - 95;
        while (f.samples.length > 2 && f.samples[0].t < cutoff) {
          f.samples.shift();
        }
        renderFighter(f);
      });

      function release(e) {
        if (f.state !== 'dragging' || e.pointerId !== f.pointerId) return;
        if (f.el.hasPointerCapture(e.pointerId)) {
          f.el.releasePointerCapture(e.pointerId);
        }
        f.el.classList.remove('is-dragging');
        f.pointerId = null;

        const first = f.samples[0];
        const last = f.samples[f.samples.length - 1];
        const dt = first && last ? Math.max(0.016, (last.t - first.t) / 1000) : 0.05;
        let vx = first && last ? (last.x - first.x) / dt : 0;
        let vy = first && last ? -(last.y - first.y) / dt : 0;

        // Clamp velocities so a wild flick feels awesome and readable
        const MAX_V = 2600;
        vx = Math.max(-MAX_V, Math.min(MAX_V, vx));
        vy = Math.max(-MAX_V, Math.min(1900, vy));

        const speed = Math.hypot(vx, vy);

        if (!f.moved && speed < 140) {
          // Clean tap/click selects the class
          f.state = 'idle';
          f.y = 0;
          f.x = f.homeX;
          f.angle = 0;
          selectClass(f.key, true);
          renderFighter(f);
          return;
        }

        // Launch throw
        selectClass(f.key, true);
        f.state = 'airborne';
        f.vx = vx;
        // A finger can only fling sideways, because up and down scrolls the page: lift it.
        f.vy = e.pointerType === 'touch' ? Math.max(vy, speed * 0.7) : Math.max(vy, speed > 220 ? 180 : 0);
        const lever = (f.grabOffsetY - f.h * 0.45) / (f.h * 0.5);
        f.angVel = (vx * 0.48) + lever * vx * 0.25;
        f.travel = 0;
        f.measureActive = true;
        ensureLoop();
      }

      f.el.addEventListener('pointerup', release);
      f.el.addEventListener('pointercancel', release);

      // Keyboard selection and arrow navigation
      f.el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectClass(f.key, true);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          const next = (f.index + 1) % keys.length;
          buttons[next].focus();
          selectClass(keys[next], true);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = (f.index - 1 + keys.length) % keys.length;
          buttons[prev].focus();
          selectClass(keys[prev], true);
        }
      });

      f.el.addEventListener('focus', () => {
        selectClass(f.key, false);
      });
    }

    // Pause physics & clip when off screen
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          stageVisible = entry.isIntersecting;
          if (stageVisible) {
            syncCastVideo();
            if (!dropped && !reducedMotionQuery.matches) dropIn();
            if (isAnyActive()) ensureLoop();
          } else {
            castVideo.pause();
            stopLoop();
          }
        }
      },
      { threshold: 0.25 }
    );
    io.observe(stage);

    let resizeRaf = null;
    window.addEventListener('resize', () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        layoutHomes(false);
      });
    });

    reducedMotionQuery.addEventListener('change', () => {
      if (reducedMotionQuery.matches) {
        stopLoop();
        castVideo.pause();
        for (const f of fighters) {
          f.state = 'idle';
          f.vx = 0;
          f.vy = 0;
          f.angVel = 0;
          f.x = f.homeX;
          f.y = 0;
          f.angle = 0;
          f.scaleX = 1;
          f.scaleY = 1;
          renderFighter(f);
        }
      } else if (stageVisible) {
        syncCastVideo();
      }
    });

    layoutHomes(true);
    selectClass('trooper', false);
  }

  /* 4. Four Maps: the picture and its clip take turns while in view */
  function initMaps() {
    const pieces = Array.from(document.querySelectorAll('.map-piece'));
    if (!pieces.length) return;
    const timers = new Map();

    function ensureSrc(piece) {
      const video = piece.querySelector('.map-video');
      if (video && !video.src && video.dataset.src) {
        video.src = video.dataset.src;
      }
      return video;
    }

    function playMap(piece) {
      if (reducedMotionQuery.matches) return;
      const video = ensureSrc(piece);
      if (!video) return;
      clearTimeout(timers.get(piece));
      video.onended = () => {
        piece.classList.remove('is-playing');
        timers.set(piece, setTimeout(() => playMap(piece), 2600));
      };
      video.play()
        .then(() => {
          piece.classList.add('is-playing');
        })
        .catch(() => {});
    }

    function pauseMap(piece) {
      clearTimeout(timers.get(piece));
      const video = piece.querySelector('.map-video');
      if (video) video.pause();
      piece.classList.remove('is-playing');
    }

    const loadObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !reducedMotionQuery.matches) {
            ensureSrc(entry.target);
            loadObserver.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '260px 0px' }
    );

    const playObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            // The place first, then the action in it.
            timers.set(entry.target, setTimeout(() => playMap(entry.target), 1200));
          } else {
            pauseMap(entry.target);
          }
        }
      },
      { threshold: 0.42 }
    );

    for (const piece of pieces) {
      loadObserver.observe(piece);
      playObserver.observe(piece);

      piece.addEventListener('pointerenter', () => playMap(piece));
    }

    reducedMotionQuery.addEventListener('change', (e) => {
      if (e.matches) {
        for (const piece of pieces) pauseMap(piece);
      }
    });
  }

  /* 5. Chaos mutators: active when in view */
  function initChaos() {
    const items = document.querySelectorAll('.chaos-item');
    if (!items.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle('is-active', entry.isIntersecting);
        }
      },
      { threshold: 0.3 }
    );

    for (const item of items) {
      observer.observe(item);
    }
  }

  /* 7. Download links from VERSION + OS highlight */
  function initDownloads() {
    const versionEl = document.getElementById('yeet-version');
    if (versionEl) versionEl.textContent = VERSION;

    const fileMap = {
      'win-x64-setup': `Yeet-${VERSION}-win-x64-setup.exe`,
      'win-x64-portable': `Yeet-${VERSION}-win-x64-portable.exe`,
      'mac-arm64': `Yeet-${VERSION}-mac-arm64.dmg`,
      'mac-x64': `Yeet-${VERSION}-mac-x64.dmg`,
      'linux-appimage': `Yeet-${VERSION}-linux-x86_64.AppImage`,
      'android-apk': `Yeet-${VERSION}.apk`,
    };

    for (const link of document.querySelectorAll('[data-file]')) {
      const filename = fileMap[link.dataset.file];
      if (filename) link.href = RELEASE_BASE + filename;
    }

    function detectOS() {
      const platform = (navigator.userAgentData?.platform || '').toLowerCase();
      const ua = (navigator.userAgent || '').toLowerCase();
      if (platform.includes('android') || ua.includes('android')) return 'android';
      if (/iphone|ipad/.test(ua) || (ua.includes('mac os') && navigator.maxTouchPoints > 1)) return 'ios';
      if (platform.includes('win') || ua.includes('windows')) return 'windows';
      if (platform.includes('mac') || (ua.includes('mac os') && !ua.includes('iphone') && !ua.includes('ipad'))) return 'mac';
      if (platform.includes('linux') || ua.includes('linux')) return 'linux';
      return null;
    }

    const detected = detectOS();
    const grid = document.getElementById('os-grid');
    if (!detected || !grid) return;

    const card = grid.querySelector(`.os-card[data-os="${detected}"]`);
    if (!card) return;

    card.classList.add('is-detected');
    const badge = card.querySelector('.os-badge');
    if (badge) badge.hidden = false;
    grid.prepend(card);
  }

  /* 8. Copy buttons with Invoker Commands + fallback */
  function initCopyButtons() {
    const timers = new WeakMap();
    let lastMessage = '';

    function legacyCopy(text) {
      const previousFocus = document.activeElement;
      const field = Object.assign(document.createElement('textarea'), { value: text });
      field.setAttribute('readonly', '');
      field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
      document.body.append(field);
      field.select();
      try {
        return document.execCommand('copy');
      } finally {
        field.remove();
        previousFocus?.focus({ preventScroll: true });
      }
    }

    function report(button, ok) {
      const tip = button.nextElementSibling;
      if (!tip) return;
      clearTimeout(timers.get(button));
      button.removeAttribute('data-copied');
      button.removeAttribute('data-failed');

      let message = ok ? 'Copied' : 'Copy failed';
      if (message === lastMessage) message += '\u00A0';
      lastMessage = message;

      tip.textContent = '';
      void button.offsetWidth;
      button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
      requestAnimationFrame(() => {
        tip.textContent = message;
      });

      timers.set(
        button,
        setTimeout(() => {
          button.removeAttribute('data-copied');
          button.removeAttribute('data-failed');
          tip.textContent = '';
        }, 2000)
      );
    }

    async function copyTarget(button, target) {
      const text = target.innerText.trim();
      if (!text) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else if (!legacyCopy(text)) {
          throw new Error('Copy failed');
        }
        report(button, true);
      } catch {
        if (legacyCopy(text)) {
          report(button, true);
        } else {
          report(button, false);
        }
      }
    }

    if ('CommandEvent' in window) {
      document.addEventListener(
        'command',
        (event) => {
          if (event.command === '--copy') {
            copyTarget(event.source, event.target);
          }
        },
        true
      );
    } else {
      document.addEventListener('click', (event) => {
        if (event.defaultPrevented) return;
        const button = event.target.closest('button[command="--copy"]');
        if (!button) return;
        const target = document.getElementById(button.getAttribute('commandfor'));
        if (target) copyTarget(button, target);
      });
    }
  }

  initHero();
  initVideoPlayers();
  initCast();
  initMaps();
  initChaos();
  initDownloads();
  initCopyButtons();
})();
