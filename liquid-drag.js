(() => {
  "use strict";

  // WebGL2 shaders ported directly from React Bits <LiquidDrag />
  const vertexShaderSource = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const fragmentShaderSource = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform sampler2D slideA, slideB;
uniform vec3 bgA, bgB;
uniform vec3 effects;
uniform float aspect, progress, velocity, pointerY;

float bell(float x) { return exp(-x * x); }

vec3 layer(sampler2D tex, vec2 p, float split, vec3 base) {
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec4 c = textureGrad(tex, p, dx, dy);
  if (split < 0.00005) return c.rgb + base * (1.0 - c.a);
  vec4 r = textureGrad(tex, p - vec2(split, 0.0), dx, dy);
  vec4 b = textureGrad(tex, p + vec2(split, 0.0), dx, dy);
  return vec3(r.r, c.g, b.b) + base * (1.0 - vec3(r.a, c.a, b.a));
}

vec3 renderSlide(vec2 p, float offset, vec3 bg, sampler2D tex, float split) {
  vec2 light = (p - vec2(0.5 - offset * 0.2, 0.28)) * vec2(aspect, 1.0);
  vec3 color = bg + 0.088 * exp(-2.45 * dot(light, light));
  vec2 q = p + vec2(offset * 0.14, 0.0);
  return layer(tex, q, split, color);
}

void main() {
  float amount = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  float speed = clamp(velocity, -3.0, 3.0);
  float y = uv.y - pointerY;
  float bow = bell(y * 3.45);
  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;
  float edge = 1.125 - 1.25 * progress + amount * (curl + 0.035 * speed - 0.185 * tanh(speed * 0.62) * bow);
  float d = uv.x - edge;
  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.16 * bow;
  float x = d / w;
  float lens = bell(x * (14.0 + 2.0 * bow));
  float band = bell(x * 6.2);
  vec2 p = uv;
  p.x += (x * 1.22 * lens - 0.004 * sin(x * 48.0) * band + 0.012 * speed * band) * amount * effects.x;
  p.y += (y * 0.023 * lens + 0.013 * sin(uv.y * 7.5 + x * 21.0) * band) * amount * effects.x;
  float split = (0.006 * lens + 0.0018 * band) * effects.y * amount;
  float mixEdge = smoothstep(-0.014, 0.014, d);
  vec3 color;
  if (mixEdge < 1.0) color = renderSlide(p, progress, bgA, slideA, split);
  if (mixEdge > 0.0) {
    vec3 other = renderSlide(p, progress - 1.0, bgB, slideB, split);
    color = mixEdge == 1.0 ? other : mix(color, other, mixEdge);
  }
  float ridge = x + 0.023 * cos(uv.y * 6.28) + 0.008 + 0.008 * sin(uv.y * 14.0);
  float glint = smoothstep(-1.25, 1.25, speed);
  float gleam = 0.19 * bell(ridge * 63.0) + 0.095 * bell(ridge * 34.0);
  gleam += mix(0.23, 0.035, glint) * bell((ridge + 0.083) * 90.0);
  gleam += mix(0.052, 0.223, glint) * bell((ridge - 0.134) * 92.0);
  gleam += 0.075 * bell((ridge - 0.207) * 52.0) + 0.061 * bell((ridge + 0.174) * 44.0);
  color += amount * effects.z * (gleam * (1.0 - color * 0.62) + 0.13 * band * (0.53 - color));
  fragColor = vec4(color, 1.0);
}`;

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function makeProgram(gl) {
    const program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertexShaderSource],
      [gl.FRAGMENT_SHADER, fragmentShaderSource],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        return null;
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    return program;
  }

  function hexToRgbNorm(hex, swatchCtx) {
    swatchCtx.fillStyle = hex || "#dfe9e3";
    swatchCtx.fillRect(0, 0, 1, 1);
    const data = swatchCtx.getImageData(0, 0, 1, 1).data;
    return [data[0] / 255, data[1] / 255, data[2] / 255];
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth, maxLines) {
    const words = String(text || "").trim().split(/\s+/);
    if (!words.length || !words[0]) return [""];
    const lines = [];
    let current = words[0];

    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length === maxLines - 1) {
          // Join remaining words on last line and truncate with ellipsis if needed
          const rest = [current, ...words.slice(i + 1)].join(" ");
          let finalLine = rest;
          while (finalLine.length > 3 && ctx.measureText(finalLine).width > maxWidth) {
            finalLine = `${finalLine.slice(0, -2).trimEnd()}…`;
          }
          lines.push(finalLine);
          return lines;
        }
      }
    }
    lines.push(current);
    return lines;
  }

  function createRenderer(canvas, items, options) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
    if (!gl) return null;
    const program = makeProgram(gl);
    if (!program) return null;

    const uniforms = {};
    for (const key of ["aspect", "progress", "velocity", "pointerY", "bgA", "bgB", "effects"]) {
      uniforms[key] = gl.getUniformLocation(program, key);
    }
    gl.uniform1i(gl.getUniformLocation(program, "slideA"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "slideB"), 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    const buffer = document.createElement("canvas");
    const ctx = buffer.getContext("2d");
    const swatchCtx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    swatchCtx.canvas.width = swatchCtx.canvas.height = 1;

    const cache = new Map();

    function uploadTexture(tex) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    function paintSlide(index, entry) {
      const item = items[index];
      const w = Math.max(640, canvas.width);
      const h = Math.max(320, canvas.height);
      const scale = w / 640;

      buffer.width = w;
      buffer.height = h;
      ctx.clearRect(0, 0, w, h);

      entry.bg = hexToRgbNorm(item.background, swatchCtx);

      // Subtle concentric calm rings in the background so liquid refraction pops beautifully
      ctx.save();
      ctx.strokeStyle = item.ringColor || "rgba(24, 38, 31, 0.055)";
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.22, h * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.22, h * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const fontFamily = options.fontFamily || '"Plus Jakarta Sans", -apple-system, sans-serif';
      const padX = Math.round(w * 0.14);
      const maxTextW = w - padX * 2;

      // Top category pill
      const pillFont = `700 ${Math.round(13.5 * scale)}px ${fontFamily}`;
      ctx.font = pillFont;
      const catLabel = item.categoryName || "Task";
      const xpLabel = item.xpLabel || "+25 XP";
      const dotR = 4.5 * scale;
      const catTextW = ctx.measureText(catLabel).width;
      const pillH = 28 * scale;
      const pillW = catTextW + dotR * 2 + 30 * scale;
      const pillY = h * 0.19;

      // XP badge width
      const xpFont = `700 ${Math.round(13 * scale)}px ${fontFamily}`;
      ctx.font = xpFont;
      const xpTextW = ctx.measureText(xpLabel).width;
      const xpPadX = 12 * scale;
      const xpW = xpTextW + xpPadX * 2;
      const gap = 10 * scale;
      const totalMetaW = pillW + gap + xpW;
      const metaStartX = (w - totalMetaW) / 2;

      // Draw category pill
      ctx.save();
      ctx.fillStyle = item.pillBg || "rgba(255, 255, 255, 0.78)";
      drawRoundedRect(ctx, metaStartX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();

      ctx.fillStyle = item.accent || "#2d6a4f";
      ctx.beginPath();
      ctx.arc(metaStartX + 13 * scale + dotR, pillY + pillH / 2, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = pillFont;
      ctx.fillStyle = item.color || "#18261f";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(catLabel, metaStartX + 21 * scale + dotR * 2, pillY + pillH / 2 + 0.5 * scale);
      ctx.restore();

      // Draw XP pill
      ctx.save();
      ctx.fillStyle = item.xpBg || "rgba(196, 129, 43, 0.14)";
      drawRoundedRect(ctx, metaStartX + pillW + gap, pillY, xpW, pillH, pillH / 2);
      ctx.fill();

      ctx.font = xpFont;
      ctx.fillStyle = item.xpColor || "#b5721d";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText(xpLabel, metaStartX + pillW + gap + xpW / 2, pillY + pillH / 2 + 0.5 * scale);
      ctx.restore();

      // Main Task Title (crisp wrapped typography)
      const len = (item.title || "").length;
      const baseFontPx = len > 72 ? 22 : len > 42 ? 26 : 31;
      const titleFontPx = Math.round(baseFontPx * scale * (options.titleSize || 1));
      ctx.font = `700 ${titleFontPx}px ${fontFamily}`;
      const lines = wrapText(ctx, item.title, maxTextW, 3);
      const lineHeight = titleFontPx * 1.24;
      const blockH = lines.length * lineHeight;
      const centerY = h * 0.55;
      const firstLineY = centerY - blockH / 2 + lineHeight / 2;

      ctx.save();
      ctx.fillStyle = item.color || "#18261f";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      lines.forEach((line, i) => {
        ctx.fillText(line, w / 2, firstLineY + i * lineHeight);
      });
      ctx.restore();

      // Bottom subtle status/rank tag
      ctx.save();
      ctx.font = `600 ${Math.round(12 * scale)}px ${fontFamily}`;
      ctx.fillStyle = item.mutedColor || "rgba(24, 38, 31, 0.58)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.footer || "", w / 2, h * 0.84);
      ctx.restore();

      uploadTexture(entry.texture);
      entry.key = `${w}x${h}`;
    }

    function ensure(index) {
      const targetKey = `${Math.max(640, canvas.width)}x${Math.max(320, canvas.height)}`;
      let entry = cache.get(index);
      if (!entry) {
        entry = {
          texture: gl.createTexture(),
          bg: [0.9, 0.94, 0.91],
          key: "",
        };
        cache.set(index, entry);
      }
      if (entry.key !== targetKey) {
        paintSlide(index, entry);
      }
      return entry;
    }

    return {
      draw(position, speed, pointerY, at) {
        const base = Math.floor(position);
        const progress = position - base;
        const current = at(base);
        const next = at(base + 1);
        const a = ensure(current);
        const b = progress ? ensure(next) : a;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, a.texture);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, b.texture);

        gl.uniform3fv(uniforms.bgA, a.bg);
        gl.uniform3fv(uniforms.bgB, b.bg);
        gl.uniform3f(
          uniforms.effects,
          options.distortion ?? 1,
          options.dispersion ?? 1,
          options.shine ?? 1
        );
        gl.uniform1f(uniforms.aspect, canvas.width / Math.max(1, canvas.height));
        gl.uniform1f(uniforms.progress, progress);
        gl.uniform1f(uniforms.velocity, speed);
        gl.uniform1f(uniforms.pointerY, pointerY);

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return true;
      },
      dispose() {
        cache.forEach((entry) => gl.deleteTexture(entry.texture));
        cache.clear();
        gl.deleteProgram(program);
      },
    };
  }

  function createLiquidDrag(host, userOptions) {
    const options = {
      items: [],
      initialIndex: 0,
      draggable: true,
      keyboard: true,
      showArrows: true,
      loop: true,
      duration: 0.85,
      dragSensitivity: 1,
      distortion: 1,
      dispersion: 1,
      shine: 1,
      titleSize: 1,
      fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      maxDpr: 2,
      ariaLabel: "Active tasks carousel",
      onIndexChange: null,
      ...userOptions,
    };

    const items = options.items;
    const count = items.length;
    if (!host || !count) return null;

    const at = (n) => (options.loop ? ((n % count) + count) % count : clamp(n, 0, count - 1));
    let selected = clamp(Math.round(options.initialIndex), 0, count - 1);
    let position = selected;
    let target = selected;
    let velocity = 0;
    let pointerY = 0.5;
    let drag = null;
    let tween = null;
    let frame = 0;
    let last = 0;

    // Build DOM
    host.innerHTML = "";
    host.className = "liquid-drag";
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", options.ariaLabel);
    host.setAttribute("aria-roledescription", "carousel");
    if (options.keyboard && count > 1) host.tabIndex = 0;
    else host.removeAttribute("tabindex");

    const canDrag = options.draggable && count > 1;
    host.style.touchAction = canDrag ? "pan-y pinch-zoom" : "auto";
    host.style.cursor = canDrag ? "grab" : "default";
    host.style.background = items[selected].background || "#dfe9e3";

    const canvas = document.createElement("canvas");
    canvas.className = "liquid-drag__canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    // Fallback HTML card (visible if WebGL2 unavailable)
    const fallbackEl = document.createElement("div");
    fallbackEl.className = "liquid-drag__fallback";
    fallbackEl.setAttribute("aria-hidden", "true");
    const fbMeta = document.createElement("div");
    fbMeta.className = "liquid-drag__fallback-meta";
    const fbTitle = document.createElement("p");
    fbTitle.className = "liquid-drag__fallback-title";
    const fbHint = document.createElement("p");
    fbHint.className = "liquid-drag__fallback-hint";
    fallbackEl.append(fbMeta, fbTitle, fbHint);
    host.appendChild(fallbackEl);

    const statusEl = document.createElement("span");
    statusEl.className = "liquid-drag__status";
    statusEl.setAttribute("aria-live", "polite");
    statusEl.setAttribute("aria-atomic", "true");
    host.appendChild(statusEl);

    if (canDrag) {
      const dragHint = document.createElement("span");
      dragHint.className = "liquid-drag__drag-hint";
      dragHint.textContent = "Drag";
      host.appendChild(dragHint);
    }

    let prevBtn = null;
    let nextBtn = null;
    if (options.showArrows && count > 1) {
      [-1, 1].forEach((step) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `liquid-drag__arrow liquid-drag__${step < 0 ? "prev" : "next"}`;
        btn.setAttribute("aria-label", step < 0 ? "Previous task" : "Next task");
        btn.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="${step < 0 ? "transform: rotate(180deg);" : ""}">
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        `;
        btn.addEventListener("click", () => go(step));
        host.appendChild(btn);
        if (step < 0) prevBtn = btn;
        else nextBtn = btn;
      });
    }

    let renderer = createRenderer(canvas, items, options);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function syncUI(useFallback) {
      const item = items[selected];
      host.style.background = item.background || "#dfe9e3";
      statusEl.textContent = `${selected + 1} of ${count}. ${item.title}`;

      if (useFallback) {
        canvas.style.visibility = "hidden";
        fallbackEl.style.display = "flex";
        fbMeta.style.color = item.accent || "#2d6a4f";
        fbMeta.textContent = `${item.categoryName || "Task"} · ${item.xpLabel || "+25 XP"}`;
        fbTitle.style.color = item.color || "#18261f";
        fbTitle.textContent = item.title;
        fbHint.style.color = item.mutedColor || "rgba(24, 38, 31, 0.65)";
        fbHint.textContent = item.footer || "";
      } else {
        canvas.style.visibility = "visible";
        fallbackEl.style.display = "none";
      }

      if (prevBtn) prevBtn.disabled = !options.loop && selected <= 0;
      if (nextBtn) nextBtn.disabled = !options.loop && selected >= count - 1;
    }

    function refresh() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function tick(now) {
      frame = 0;
      const dt = clamp((now - last) / 1000 || 0.016, 0.001, 0.05);
      last = now;
      const before = position;

      if (drag && renderer && !motion.matches) {
        const offset = position - target;
        const decay = Math.exp(-20 * dt);
        const travel = (velocity + 20 * offset) * dt;
        position = target + (offset + travel) * decay;
        velocity = (velocity - 20 * travel) * decay;
        if (Math.abs(target - position) < 0.0001 && Math.abs(velocity) < 0.001) {
          position = target;
          velocity = 0;
        }
      } else if (tween) {
        const t = !renderer || motion.matches || tween.length <= 0
          ? 1
          : clamp((now - tween.start) / tween.length, 0, 1);
        let ease = t * t * (3 - 2 * t);
        if (tween.momentum !== null) {
          const slope = 1 - tween.momentum;
          ease = (1 - (1 + 7 * t * slope) * Math.exp(-7 * t)) / (1 - (1 + 7 * slope) * Math.exp(-7));
        }
        position = tween.from + (tween.to - tween.from) * ease;
        velocity += ((position - before) / dt - velocity) * (1 - Math.exp(-dt / 0.035));
        if (t === 1) {
          selected = position = target = at(tween.to);
          tween = null;
          velocity = 0;
        }
      }

      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width && height && renderer) {
        const dpr = Math.min(
          window.devicePixelRatio || 1,
          Math.max(0.5, options.maxDpr),
          Math.sqrt(2400000 / (width * height))
        );
        const w = Math.round(width * dpr);
        const h = Math.round(height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        renderer.draw(position, velocity, pointerY, at);
        syncUI(false);
      } else if (!renderer) {
        syncUI(true);
      }

      if (tween || (drag && renderer && !motion.matches && (position !== target || Math.abs(velocity) > 0.001))) {
        refresh();
      }
    }

    function animate(to, release) {
      const lead = target - position;
      target = options.loop ? to : at(to);
      const next = at(target);
      const distance = Math.min(1, Math.abs(target - position));
      const length = Math.max(0, options.duration) * (release ? 800 : 1000 * Math.sqrt(distance));
      tween = {
        from: position,
        to: target,
        start: performance.now(),
        length: position === target ? 0 : length,
        momentum: release && distance > 0 ? clamp((1.38 * lead) / (target - position), 0, 1) : null,
      };
      if (next !== selected) {
        selected = next;
        syncUI(!renderer);
        if (typeof options.onIndexChange === "function") options.onIndexChange(next);
      }
      refresh();
    }

    function go(step) {
      if (count < 2 || drag) return;
      pointerY = 0.5;
      const next = (tween ? tween.to : selected) + step;
      if (Math.abs(next - position) > 2 || (!options.loop && at(next) !== next)) return;
      animate(next, false);
    }

    function goTo(index) {
      const clamped = at(index);
      if (count < 2 || drag || clamped === selected) return;
      pointerY = 0.5;
      animate(clamped, false);
    }

    function onKeyDown(e) {
      if (!options.keyboard || count < 2 || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        go(e.key === "ArrowRight" ? 1 : -1);
      }
    }

    function onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0 || !options.draggable || count < 2 || e.target.closest("button")) return;
      const bounds = host.getBoundingClientRect();
      host.setPointerCapture(e.pointerId);
      host.style.cursor = "grabbing";
      host.focus({ preventScroll: true });
      drag = { id: e.pointerId, x: e.clientX, origin: position, time: e.timeStamp, speed: 0, bounds };
      tween = null;
      velocity = 0;
      target = position;
      pointerY = clamp((e.clientY - bounds.top) / bounds.height, 0, 1);
    }

    function onPointerMove(e) {
      if (!drag || drag.id !== e.pointerId) return;
      const { bounds, origin, x } = drag;
      const delta = ((x - e.clientX) * options.dragSensitivity) / Math.max(1, bounds.width);
      const value = clamp(origin + delta, Math.ceil(origin) - 1, Math.floor(origin) + 1);
      const next = options.loop ? value : at(value);
      const speed = ((next - target) * 1000) / Math.max(8, e.timeStamp - drag.time);
      drag.speed = 0.4 * drag.speed + 0.6 * speed;
      drag.time = e.timeStamp;
      pointerY = clamp((e.clientY - bounds.top) / bounds.height, 0, 1);
      target = next;
      refresh();
    }

    function onPointerUp(e) {
      if (!drag || drag.id !== e.pointerId) return;
      const { origin, speed, time } = drag;
      const delta = target - origin;
      const flick = e.timeStamp - time < 100 && Math.abs(speed) > 0.55 && Math.abs(delta) > 0.025;
      const advance = e.type === "pointerup" && (Math.abs(delta) > 0.15 || flick);
      const to = advance ? (delta > 0 ? Math.floor(origin) + 1 : Math.ceil(origin) - 1) : Math.round(origin);
      drag = null;
      host.style.cursor = canDrag ? "grab" : "default";
      animate(to, true);
    }

    function onContextLost(e) {
      e.preventDefault();
      if (renderer) renderer.dispose();
      renderer = null;
      syncUI(true);
    }

    function onContextRestored() {
      renderer = createRenderer(canvas, items, options);
      refresh();
    }

    const observer = new ResizeObserver(refresh);
    observer.observe(host);

    host.addEventListener("keydown", onKeyDown);
    host.addEventListener("pointerdown", onPointerDown);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerup", onPointerUp);
    host.addEventListener("pointercancel", onPointerUp);
    host.addEventListener("lostpointercapture", onPointerUp);
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    syncUI(!renderer);
    refresh();

    return {
      go,
      goTo,
      getIndex: () => selected,
      dispose() {
        observer.disconnect();
        host.removeEventListener("keydown", onKeyDown);
        host.removeEventListener("pointerdown", onPointerDown);
        host.removeEventListener("pointermove", onPointerMove);
        host.removeEventListener("pointerup", onPointerUp);
        host.removeEventListener("pointercancel", onPointerUp);
        host.removeEventListener("lostpointercapture", onPointerUp);
        canvas.removeEventListener("webglcontextlost", onContextLost);
        canvas.removeEventListener("webglcontextrestored", onContextRestored);
        if (frame) cancelAnimationFrame(frame);
        if (renderer) renderer.dispose();
      },
    };
  }

  window.createLiquidDrag = createLiquidDrag;
})();
