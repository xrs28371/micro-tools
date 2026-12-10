(() => {
  const home = document.body;

  const header = home.querySelector('header');
  const beats = [...home.querySelectorAll('.story-beat')];
  const motion = matchMedia('(prefers-reduced-motion:reduce)');
  const narrow = matchMedia('(max-width:700px)');
  function ink(svg) {
    const piece = { svg };
    for (const key of ['paper', 'fold', 'shadow', 'stamp', 'slot', 'file']) {
      piece[key] = svg.querySelector(`[data-${key}]`);
    }
    for (const key of ['tag', 'edge']) piece[key + 's'] = svg.querySelectorAll(`[data-${key}]`);
    return piece;
  }
  const rail = ink(home.querySelector('.story-rail'));
  const local = beats.map((beat) => ink(beat.querySelector('.story-local')));
  const layers = home.querySelectorAll('[data-intro]');
  const [corner, line, sheet, flap] = layers;
  const intent = new AbortController();
  let start, shown, lastY;
  const menu = home.querySelector('.menu');
  const observer = new ResizeObserver(invalidate);
  let anchors, headerSize, frame;

  const clamp = (value) => Math.min(1, Math.max(0, value));

  function ease(value, [x1, y1, x2, y2]) {
    if (value === 0 || value === 1) return value;
    const bezier = (t, a, b) => 3 * (1 - t) * t * ((1 - t) * a + t * b) + t ** 3;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      if (bezier(mid, x1, x2) < value) low = mid;
      else high = mid;
    }
    return bezier((low + high) / 2, y1, y2);
  }

  const enter = [.22, .61, .36, 1];
  const leave = [.4, 0, .6, 1];
  const phase = (p, from, to, curve = enter) => ease(clamp((p - from) / (to - from)), curve);
  const ms = (value) => value / 120;
  const fade = (node, v) => node.style.opacity = v;
  const move = (node, v) => node.style.transform = v;

  function measure(y) {
    const viewport = document.documentElement.clientHeight;
    const max = Math.max(0, document.documentElement.scrollHeight - viewport);
    anchors = [0];
    for (const beat of beats.slice(1)) {
      const cut = beat.getBoundingClientRect().top + y - viewport / 2;
      anchors.push(Math.min(max, Math.max(anchors.at(-1), cut)));
    }
    anchors.push(max);
  }

  function position(y) {
    for (let i = 1; i < anchors.length; i++) {
      if (y <= anchors[i] && anchors[i] > anchors[i - 1]) {
        return 20 * (i - 1 + clamp((y - anchors[i - 1]) / (anchors[i] - anchors[i - 1])));
      }
    }
    return anchors.at(-1) ? 100 : 0;
  }

  function details(p, { fold, tags, stamp, edges, slot, file }, mobile) {
    if (fold) {
      const width = 6 + 10 * phase(p, ms(80), 12);
      const tuck = 4 * phase(p, 56, 60, leave);
      move(fold, mobile
        ? `translateX(${3 * (1 - phase(p, ms(80), 12))}px)`
        : `translateX(${-tuck}px) scaleX(${width / 16})`);
    }
    tags.forEach((tag, i) => move(tag, `scaleX(${phase(p, 22 + i * 2.5, 24.5 + i * 2.5)})`));
    if (stamp) {
      const press = phase(p, 40, 46);
      fade(stamp, press);
      move(stamp, `scale(${1.08 - .08 * press})`);
    }
    const ranges = [[60, 65], [65, 72], [72, 77]];
    edges.forEach((edge, i) => {
      const align = phase(p, ...ranges[i]);
      fade(edge, align);
      move(edge, `translateX(${(mobile ? 3 : 6) * (1 - align)}px)`);
    });
    if (slot) move(slot, `scaleX(${phase(p, 80, 88)})`);
    if (file) {
      const archive = phase(p, 88, 98, leave);
      move(file, `translateY(${3 * archive}px)`);
      fade(file, phase(p, 80, 84) * (1 - phase(p, 98, 100, leave)));
    }
  }

  function draw(p) {
    const beat = Math.max(0, Math.ceil(p / 20) - 1);
    const t = p - 20 * beat;
    const front = phase(t, 0, ms(240));
    const back = phase(t, ms(80), ms(400));
    const backOut = phase(t, 18, 18 + ms(160), leave);
    const frontOut = phase(t, 18 + ms(80), 20, leave);
    const frontOffset = front - frontOut;
    const backOffset = back - backOut;
    if (narrow.matches) {
      local.forEach((piece, i) => {
        details(p, piece, true);
        fade(piece.svg, i === beat ? 1 - .25 * frontOffset : 1);
      });
    } else {
      const { svg, paper, shadow, fold } = rail;
      const turn = -8 * (1 - phase(p, 12, 20));
      const tilt = 3 * phase(p, 77, 80);
      const archive = 16 * phase(p, 88, 98, leave);
      const hide = phase(p, 98, 100, leave);
      const float = 2 * frontOffset;
      move(paper, `perspective(800px) translateY(${float + archive}px) rotateY(${turn}deg) rotateZ(${tilt}deg)`);
      const shadowY = -4 * phase(p, 12, 20, leave) + 8 * phase(p, 37, 40);
      move(shadow, `translateY(${shadowY + 2 * backOffset}px)`);
      fade(shadow, (.65 + .25 * backOffset) * (1 - hide));
      fade(paper, 1 - hide);
      fade(fold, 1 - phase(p, 98, 100, leave));
      fade(svg, 1);
      details(p, rail, false);
    }
  }

  const eligible = () => scrollY === 0 && !document.hidden && !location.href.includes('#');

  const clearStyle = (node) => node.removeAttribute('style');

  function consume() {
    lastY = null;
    if (start === null) return;
    start = null;
    intent.abort();
    layers.forEach(clearStyle);
  }

  function handoff(e) {
    if (e.type === 'visibilitychange' && !document.hidden) return;
    if (e.type === 'wheel' && !(e.deltaX || e.deltaY || e.deltaZ)) return;
    consume();
    if (e.target === narrow) anchors = null;
    queue();
  }

  const pulse = (t, a, b, c) => phase(t, a, b) - phase(t, b, c, leave);

  function sample(t) {
    const mobile = narrow.matches;
    const paper = pulse(t, 0, 180, 700);
    fade(mobile ? corner : sheet, 1 - (mobile ? .16 : .08) * paper);
    if (mobile) move(corner, `scaleX(${1 - .14 * paper})`);
    else {
      const fold = pulse(t, 80, 230, 650);
      move(sheet, `translateY(${3 * paper}px) scaleX(${1 - .2 * paper})`);
      move(flap, `scaleY(${1 - .55 * fold})`);
      fade(flap, 1 - .24 * fold);
    }
    const lightIn = phase(t, 320, 660, leave);
    const lightOut = phase(t, 660, 1000);
    const [width, rise, tail, alpha] = mobile ? [.2, .52, .28, .45] : [.12, .66, .22, .55];
    move(line, `scaleX(${width + rise * lightIn + tail * lightOut})`);
    if (t > 320) fade(line, alpha * (lightIn - lightOut));
  }

  function render(ts) {
    frame = undefined;
    if (motion.matches) return syncMotion();
    const y = scrollY;
    if (!anchors) {
      const height = header.getBoundingClientRect().height;
      if (height !== headerSize) {
        headerSize = height;
        home.style.setProperty('--story-header', `${height}px`);
        return queue();
      }
      measure(y);
    }
    if (start !== null && (ts - start >= 1000 || menu.open || !eligible())) consume();
    if (lastY !== y) draw(position(y));
    lastY = y;
    if (!shown || start === null) return;
    start ??= ts;
    sample(ts - start);
    queue();
  }

  function queue() {
    if (!motion.matches) frame ??= requestAnimationFrame(render);
  }

  function invalidate() {
    anchors = lastY = null;
    queue();
  }

  function syncMotion() {
    const method = motion.matches ? 'removeEventListener' : 'addEventListener';
    window[method]('scroll', handoff);
    for (const view of [window, visualViewport]) view?.[method]('resize', invalidate);
    document.fonts[method]('loadingdone', invalidate);
    if (!motion.matches) {
      [header, ...beats].forEach((node) => observer.observe(node));
      return invalidate();
    }
    consume();
    observer.disconnect();
    cancelAnimationFrame(frame);
    frame = undefined;
    home.querySelectorAll('svg[style],svg [style]').forEach(clearStyle);
  }

  const options = { passive: true, signal: intent.signal };
  for (const type of ['hashchange', 'popstate', 'pagehide', 'touchmove', 'wheel']) {
    addEventListener(type, handoff, options);
  }
  document.addEventListener('visibilitychange', handoff, options);
  menu.addEventListener('toggle', handoff, options);
  addEventListener('pageshow', (e) => {
    shown = true;
    if (e.persisted) consume();
    invalidate();
  });
  narrow.addEventListener('change', handoff);
  // 只在确定是后退/前进导航或锚点时跳过入场；导航类型取不到（老 WebKit 返回空数组）
  // 或加载瞬间可见性不确定时，默认播放——不要因门控误判把动画永久关掉。
  // 滚动/隐藏/菜单等情况仍由 render() 里的 !eligible() / menu.open 兜底。
  const navType = performance.getEntriesByType('navigation')[0]?.type
    ?? (performance.navigation && performance.navigation.type === 2 ? 'back_forward' : undefined);
  if (location.href.includes('#') || navType === 'back_forward') consume();
  motion.addEventListener('change', syncMotion);
  document.fonts.ready.then(invalidate);
  syncMotion();
})();
