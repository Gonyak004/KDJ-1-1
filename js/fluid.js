// The surface is a rotating 3D tube. A normal map of the studio lighting
// keeps reflection and refraction detail independent of the mesh resolution.
(() => {
  let canvas = document.querySelector('#fluid');
  let gl = canvas.getContext('webgl2', { antialias: true });
  const control = document.querySelector('.fluid-control');
  const pause = document.querySelector('.motion-toggle');
  const meter = control.querySelector('progress');
  const label = document.querySelector('#fluid-state');
  const hint = document.querySelector('#fluid-hint');
  const intro = document.querySelector('.intro');
  const figure = control.closest('.specimen');
  const home = figure.parentElement;
  const entryHints = { idle: '길게 눌러 입장하기', holding: '계속 누르세요' };
  const homeHints = { idle: '길게 눌러보세요', holding: '놓으면 풀려요' };
  const holdTime = 1320;
  let entering = false;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const { sin, cos, sqrt, floor, min, max } = Math;
  const mix = (a, b, weight) => a + (b - a) * weight;
  const clamp = (n) => min(1, max(0, n));
  const smooth = (n) => n * n * (3 - 2 * n);

  // Precompute a spherical material texture. The reflected studio has
  // curved softboxes, a dark horizon and a narrow vermilion reflector.
  const textureSize = 512;
  const material = new Uint32Array(textureSize * textureSize);
  const band = (distance, width) => 1 / (1 + (distance / width) ** 4);
  const channel = (value) => min(255, max(0, value)) | 0;
  const rgb = (r, g, b) => (255 << 24) | (channel(b) << 16) | (channel(g) << 8) | channel(r);

  function blend(first, second, weight) {
    return rgb(
      mix(first & 255, second & 255, weight),
      mix((first >> 8) & 255, (second >> 8) & 255, weight),
      mix((first >> 16) & 255, (second >> 16) & 255, weight)
    );
  }

  function sampleLight(u, v, smoothFaces) {
    const col = floor(u);
    const row = floor(v);
    const top = row * textureSize + col;
    // Interpolate the large, almost flat faces to avoid visible color bands.
    if (!smoothFaces) return material[top];
    const bottom = top + textureSize;
    return blend(
      blend(material[top], material[top + 1], u - col),
      blend(material[bottom], material[bottom + 1], u - col),
      v - row
    );
  }

  function lightStudio() {
    for (let i = 0; i < material.length; i++) {
      const x = (i % textureSize) / 255.5 - 1;
      const y = floor(i / textureSize) / 255.5 - 1;
      const z = sqrt(max(0, 1 - x * x - y * y));
      const rx = 2 * x * z;
      const ry = 2 * y * z;
      const rz = 2 * z * z - 1;
      const horizon = ry + .29 * rx + .13 * sin(5 * rx + 2 * rz);
      const side = rx - .28 * ry - .52 * rz;
      const sky = clamp(.63 - .29 * horizon + .17 * rx);
      const depth = band(horizon - .16, .22) * .85 + .86 * band(side + .65, .22);
      const rim = band(z - .24, .085) + band(z, .12);
      const light = 142 * band(horizon + .45, .095) + 115 * band(side - .52, .073)
        + 250 * band(horizon - .64, .034) + 213 * band(side + .5, .026)
        + 183 * band(z - .35, .033) + 235 * band(z - .13, .016)
        + 102 * band(side + 1.04, .031) + 235 * band(horizon + .94, .016);
      const shade = clamp(depth + rim + .44 * band(horizon + .33, .095));
      const silver = 19 + (225 * sky + 40) * (1 - shade) + light;
      const reflectedRed = band(horizon - .41, .12) + .88 * band(side - .3, .07);
      const tint = clamp(reflectedRed) * (1 - clamp(light / 155));
      material[i] = rgb(
        mix(silver, 250 - shade * 62, tint),
        mix(silver + 2, 69 - shade * 34, tint),
        mix(silver + 4, 24 - shade * 14, tint)
      );
    }
  }

  const rings = gl ? 216 : 144;
  const sides = gl ? 96 : 72;
  const count = rings * sides;
  const indicesPerQuad = 6;
  const indices = new Uint16Array(count * indicesPerQuad);
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % sides ? i + 1 : i + 1 - sides;
    const across = (i + sides) % count;
    indices.set([i, across, next, next, across, (next + sides) % count], i * indicesPerQuad);
  }
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const z = new Float32Array(count);
  const normalX = new Float32Array(count);
  const normalY = new Float32Array(count);
  let frame, pixels, depth;
  let width, height, scale;

  function resize() {
    // Sample above display resolution, including on standard-density monitors.
    const density = max(1.45, window.devicePixelRatio);
    const target = min(gl ? 2048 : 1440, Math.round(canvas.clientWidth * density));
    if (!target || target === width) return;
    width = target;
    height = Math.round(width / 1.22);
    canvas.width = width;
    canvas.height = height;
    scale = width / 3.15;
    if (gl) {
      gl.viewport(0, 0, width, height);
      return;
    }
    frame = context.createImageData(width, height);
    pixels = new Uint32Array(frame.data.buffer);
    depth = new Float32Array(pixels.length);
  }

  // A polygon radius varies with angle to give the solid a flat cut
  // between each pair of corners.
  function polygon(angle, edges) {
    const step = tau / edges;
    return cos(step / 2) / cos(angle % step - step / 2);
  }

  const crossSection = Array.from({ length: sides }, (_, side) => {
    const b = tau * side / sides;
    return { b, edge: .385 * polygon(b, 8), horizontal: cos(b), vertical: sin(b) };
  });

  function shape(time, hardness, kick) {
    const tilt = .53 + .24 * sin(time * .46);
    const roll = -.39 + .18 * sin(time * .58);
    const spin = time * .39;
    const lean = cos(tilt);
    const lift = sin(tilt);
    const horizontal = cos(roll);
    const vertical = sin(roll);
    const crystal = smooth(hardness);
    for (let ring = 0; ring < rings; ring++) {
      const a = tau * ring / rings;
      const angle = a + spin;
      const wave = sin(3 * a + time * 1.13);
      const bend = .16 * sin(2 * a - time) + .066 * cos(4 * a + .7 * time);
      const center = .68 + .065 * wave + .032 * cos(5 * a - time * 1.4);
      const thickness = .355 + .066 * sin(3 * a - time * .7) + .041 * sin(2 * a + time);
      const cut = polygon(a, 8);
      const ripple = cos(angle + roll - impactAngle);
      const twist = 2 * a + .58 * time;
      const radialX = cos(angle);
      const radialY = sin(angle);
      for (let side = 0; side < sides; side++) {
        const i = ring * sides + side;
        const { b, edge, horizontal: dx, vertical: dy } = crossSection[side];
        const flow = .037 * sin(3 * b + twist + wave) + .022 * cos(2 * b - 5 * a + time)
          + .012 * sin(5 * b + 7 * a - 1.3 * time)
          + .004 * sin(9 * b - 11 * a + 2 * wave + time);
        const radius = thickness + flow + kick * .075 * sin(6 * ripple + b - 3 * time);
        const distance = mix(center + radius * dx, (.71 + edge * dx) * cut, crystal);
        const offset = mix(bend + radius * dy, edge * dy, crystal);
        const px = distance * radialX;
        const py = distance * radialY * lean - offset * lift;
        x[i] = width / 2 + (px * horizontal - py * vertical) * scale * (1 + .055 * kick);
        y[i] = height / 2 + (py * horizontal + px * vertical) * scale * (1 - .09 * kick);
        z[i] = (distance * radialY * lift + offset * lean) * scale;
      }
    }
  }

  // Trace the same mesh just once for the three sketches below the hero.
  function drawMeshStudy() {
    const study = document.querySelector('#mesh-study');
    const pen = study.getContext('2d');
    const spacing = study.width / 3;
    const ratio = spacing / (2.6 * scale);
    pen.strokeStyle = '#c6431d';
    pen.lineWidth = 1.9 / ratio;
    [0, .56, 1].forEach((strength, stage) => {
      shape(.9, strength, 0);
      pen.save();
      pen.translate(spacing * (stage + .5), study.height / 2);
      pen.scale(ratio, ratio);
      pen.translate(-width / 2, -height / 2);
      pen.beginPath();
      for (let ring = 0; ring < rings; ring += rings / 24) {
        const start = ring * sides;
        pen.moveTo(x[start], y[start]);
        for (let i = start + 1; i < start + sides; i++) pen.lineTo(x[i], y[i]);
        pen.closePath();
      }
      for (let side = 0; side < sides; side += sides / 8) {
        pen.moveTo(x[side], y[side]);
        for (let i = side + sides; i < count; i += sides) pen.lineTo(x[i], y[i]);
        pen.closePath();
      }
      pen.stroke();
      pen.restore();
    });
  }

  function calculateNormal(i) {
    // The first triangle already contains both forward neighbors, including seams.
    const offset = i * indicesPerQuad;
    const right = indices[offset + 1];
    const left = (i + count - sides) % count;
    const up = i % sides === 0 ? i + sides - 1 : i - 1;
    const down = indices[offset + 2];
    const ax = x[right] - x[left];
    const ay = y[right] - y[left];
    const az = z[right] - z[left];
    const bx = x[down] - x[up];
    const by = y[down] - y[up];
    const bz = z[down] - z[up];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const length = sqrt(nx * nx + ny * ny + nz * nz);
    normalX[i] = nx / length;
    normalY[i] = ny / length;
  }

  // Rasterize the visible triangles with a depth buffer and interpolate the
  // normals across each face. As pressure rises, each facet gets a single normal.
  function triangle(a, b, c, facet) {
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const ex = x[c] - x[a];
    const ey = y[c] - y[a];
    const area = dx * ey - ex * dy;
    if (area <= 0) return;
    const dz = z[b] - z[a];
    const ez = z[c] - z[a];
    const nx = dy * ez - dz * ey;
    const ny = dz * ex - dx * ez;
    const flat = facet / sqrt(nx * nx + ny * ny + area * area);
    const startX = max(0, Math.ceil(min(x[a], x[b], x[c])));
    const endX = min(width - 1, floor(max(x[a], x[b], x[c])));
    const startY = max(0, Math.ceil(min(y[a], y[b], y[c])));
    const endY = min(height - 1, floor(max(y[a], y[b], y[c])));
    for (let row = startY; row <= endY; row++) {
      const relativeY = row - y[a];
      for (let col = startX; col <= endX; col++) {
        const relativeX = col - x[a];
        const u = (relativeX * ey - relativeY * ex) / area;
        const v = (relativeY * dx - relativeX * dy) / area;
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const index = row * width + col;
        const distance = z[a] + u * dz + v * ez;
        if (distance < depth[index]) continue;
        depth[index] = distance;
        const sx = normalX[a] * w + normalX[b] * u + normalX[c] * v;
        const sy = normalY[a] * w + normalY[b] * u + normalY[c] * v;
        const dxLight = sx * (1 - facet) + nx * flat;
        const dyLight = sy * (1 - facet) + ny * flat;
        // Offset the view across the lens so flat faces reflect different
        // parts of the light source from their inner to their outer edge.
        const tx = 256 + 213 * dxLight + 70 * (col / width - .5);
        const ty = 256 + 213 * dyLight + 70 * (row / height - .5);
        const reflection = sampleLight(tx, ty, facet > .45);
        const innerX = 256 - 185 * dyLight + 137 * (col / width - .5);
        const innerY = 256 - 185 * dxLight - distance / scale * 50;
        const inner = sampleLight(innerX, innerY, facet > .45);
        const shine = (reflection & 255) / 255;
        const weight = .38 - .33 * shine;
        pixels[index] = blend(reflection, inner, weight);
      }
    }
  }

  const drops = [
    [-1.15, -.49, .084], [-.98, -.72, .03], [.89, -.91, .055],
    [1.27, .4, .097], [1.13, .64, .033], [-.95, .79, .046],
  ];

  function positionDrops(time, hardness, drawDrop) {
    const spread = intro.open ? min(1, window.innerWidth / canvas.clientWidth * 1.08) : 1;
    drops.forEach(([cx, cy, size], index) => {
      const phase = .83 * time + 2.3 * index;
      const radius = scale * size * (1 - .52 * hardness);
      const centerX = width / 2 + scale * (cx * spread + .055 * cos(phase));
      const centerY = height / 2 + scale * (cy + .087 * sin(phase));
      drawDrop(centerX, centerY, radius, index);
    });
  }

  function paintDrop(centerX, centerY, radius) {
    for (let row = floor(centerY - radius); row <= centerY + radius + 1; row++) {
      for (let col = floor(centerX - radius); col <= centerX + radius + 1; col++) {
        const nx = (col - centerX) / radius;
        const ny = (row - centerY) / radius;
        const distance = sqrt(nx * nx + ny * ny);
        const coverage = clamp(.5 + radius * (1 - distance));
        if (!coverage) continue;
        const factor = 254 / max(1, distance);
        const color = sampleLight(256 + nx * factor, 256 + ny * factor, true);
        const i = row * width + col;
        pixels[i] = pixels[i] ? blend(pixels[i], color, coverage)
          : (color & 0xffffff) | (Math.round(255 * coverage) << 24);
      }
    }
  }

  function drawSoftware(time, hardness, facet) {
    pixels.fill(0);
    depth.fill(-Infinity);
    for (let i = 0; i < indices.length; i += 3) {
      triangle(indices[i], indices[i + 1], indices[i + 2], facet);
    }
    positionDrops(time, hardness, paintDrop);
    context.putImageData(frame, 0, 0);
  }

  // Use the same geometry and studio light as the Canvas fallback. Multisampling
  // smooths the silhouette, mipmaps soften tiny reflections as the surface turns.
  function createRenderer() {
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec3 position;
      layout(location=1) in vec2 normal;
      uniform vec2 size;
      uniform bool droplet;
      out vec3 point;
      out vec2 surface;
      void main() {
        point = position / size.x;
        surface = normal;
        vec2 xy = (position.xy / size * 2.0 - 1.0) * vec2(1.0, -1.0);
        gl_Position = vec4(xy, droplet ? -0.99 : -point.z * 2.0, 1.0);
        gl_PointSize = droplet ? 2.0 * position.z + 2.0 : 1.0;
      }`);
    attach(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      uniform sampler2D studio;
      uniform bool droplet;
      uniform float facet;
      uniform vec2 size;
      in vec3 point;
      in vec2 surface;
      out vec4 color;
      void main() {
        if (droplet) {
          float radius = point.z * size.x;
          vec2 d = (gl_PointCoord * 2.0 - 1.0) * (radius + 1.0);
          float coverage = 1.0 - smoothstep(radius - 0.8, radius + 0.8, length(d));
          vec3 light = texture(studio, 0.5 + 0.495 * d / radius).rgb;
          color = vec4(light * coverage, coverage);
          return;
        }
        vec3 face = normalize(cross(dFdy(point), dFdx(point)));
        vec2 n = mix(surface, face.xy, facet);
        vec2 offset = point.xy - vec2(0.5, 0.5 * size.y / size.x);
        vec2 outerUV = 213.0 * n + 70.0 * offset;
        vec2 innerUV = -185.0 * n.yx + vec2(137.0 * offset.x, -157.5 * point.z);
        vec3 outerLight = texture(studio, 0.5 + outerUV / 512.0, 0.4).rgb;
        vec3 innerLight = texture(studio, 0.5 + innerUV / 512.0, 0.4).rgb;
        color = vec4(mix(outerLight, innerLight, 0.38 - 0.33 * outerLight.r), 1.0);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const size = gl.getUniformLocation(program, 'size');
    const facetStrength = gl.getUniformLocation(program, 'facet');
    const droplet = gl.getUniformLocation(program, 'droplet');
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, textureSize, textureSize, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(material.buffer));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // The topology is fixed. Only positions and normals change between frames.
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    const vertices = new Float32Array((count + drops.length) * 5);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.frontFace(gl.CW);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    return (time, hardness, facet) => {
      for (let i = 0; i < count; i++) {
        const start = i * 5;
        vertices[start] = x[i];
        vertices[start + 1] = y[i];
        vertices[start + 2] = z[i];
        vertices[start + 3] = normalX[i];
        vertices[start + 4] = normalY[i];
      }
      positionDrops(time, hardness, (cx, cy, radius, i) => {
        vertices.set([cx, cy, radius], (count + i) * 5);
      });
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(size, width, height);
      gl.uniform1f(facetStrength, facet);
      gl.uniform1i(droplet, 0);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.BLEND);
      gl.uniform1i(droplet, 1);
      gl.drawArrays(gl.POINTS, count, drops.length);
      gl.disable(gl.BLEND);
    };
  }

  let renderSurface = drawSoftware;
  function draw(time, hardness, kick) {
    shape(time, hardness, kick);
    for (let i = 0; i < count; i++) calculateNormal(i);
    const facet = .63 * smooth(clamp((hardness - .42) / .58));
    renderSurface(time, hardness, facet);
  }

  let reduced = reduceMotion.matches;
  let paused = reduced;
  let visible = false;
  let animation = 0;
  let previous = 0;
  let time = .4;
  let hardness = 0;
  let pressedAt = -10000;
  let impactAngle = 0;
  let initialStrength = 0;
  let releasedAt = 0;
  let releasedStrength = 0;
  let input = null;

  // Move the same surface into the hero, keeping its final angle and facets.
  async function enterHome() {
    entering = true;
    input = null;
    releasedStrength = hardness = 1;
    draw(time, 1, 0);
    meter.value = 100;
    label.textContent = '고체';
    hint.textContent = '입장합니다';
    intro.classList.add('solid');
    await new Promise((resolve) => setTimeout(resolve, 350));

    const first = canvas.getBoundingClientRect();
    if (!reduced) document.body.classList.add('entering');
    intro.close();
    home.append(figure);
    window.scrollTo({ top: 0, behavior: 'instant' });
    showHint(false);
    if (!reduced) {
      const last = canvas.getBoundingClientRect();
      const x = first.left - last.left;
      const y = first.top - last.top;
      const scale = first.width / last.width;
      const movement = canvas.animate([
        { transform: `translate(${x}px, ${y}px) scale(${scale})` },
        { transform: 'none' }
      ], { duration: 850, easing: 'cubic-bezier(.22,.75,.19,1)' });
      await movement.finished.catch(() => {});
    }
    document.body.classList.remove('entering');
    entering = false;
    resize();
    releasedAt = performance.now();
    schedule();
  }

  const impactDuration = 120;
  const impactStrength = () => intro.open ? .22 : .56;

  function holdComplete(now) {
    return intro.open && input !== null && now - pressedAt >= holdTime;
  }

  function updatePressure(now) {
    const elapsed = max(0, now - pressedAt);
    // Let even a very short tap finish its initial compression before relaxing.
    if (input !== null || now < releasedAt) {
      const impact = impactStrength() * smooth(clamp(elapsed / impactDuration));
      const buildup = smooth(clamp((elapsed - impactDuration) / (holdTime - impactDuration)));
      hardness = mix(max(initialStrength, impact), 1, buildup);
    } else {
      const recovery = clamp((now - releasedAt) / (580 + 620 * releasedStrength));
      hardness = releasedStrength * (1 - smooth(recovery));
    }
    renderPressure(elapsed, input !== null);
  }

  function renderPressure(elapsed, holding) {
    // Entry needs one continuous hold, even if the surface is still recovering.
    let percent = Math.round(100 * hardness);
    if (intro.open) percent = holding ? floor(100 * clamp(elapsed / holdTime)) : 0;
    if (meter.value !== percent) meter.value = percent;
    const state = percent === 100 ? '고체' : hardness > .01 ? '반고체' : '유체';
    if (label.textContent !== state) label.textContent = state;
    showHint(holding);
  }

  function showHint(holding) {
    const messages = intro.open ? entryHints : homeHints;
    const instruction = holding ? messages.holding : messages.idle;
    if (hint.textContent !== instruction) hint.textContent = instruction;
  }

  function schedule() {
    if (!animation && visible && !document.hidden) animation = requestAnimationFrame(tick);
  }

  function tick(now) {
    animation = 0;
    if (entering || document.hidden) return;
    const elapsed = now - previous;
    if (elapsed < 1000 / 60 - 1) {
      schedule();
      return;
    }
    previous = now;
    if (reduced !== reduceMotion.matches) syncMotion();
    if (holdComplete(now)) {
      enterHome();
      return;
    }
    updatePressure(now);
    drawFrame(now, elapsed);
    if (needsNextFrame(now)) schedule();
  }

  function drawFrame(now, elapsed) {
    if (!paused) time += min(elapsed, 60) * (intro.open ? .00145 : .001) * (1 - hardness ** 2);
    const age = max(0, (now - pressedAt) / 1000);
    const kick = reduced ? 0 : sin(age * 17) * Math.exp(-age * 5);
    draw(time, hardness, kick);
  }

  function needsNextFrame(now) {
    if (!paused && hardness < 1) return true;
    if (input !== null) return intro.open || hardness < 1;
    return hardness > 0 || now < releasedAt;
  }

  function press(key, angle = 0) {
    if (entering || input !== null) return;
    input = key;
    impactAngle = angle;
    pressedAt = performance.now();
    initialStrength = intro.open ? min(hardness, .75) : hardness;
    if (intro.open) intro.classList.add('holding');
    schedule();
  }

  function release(key, completed = false) {
    if (input === null || input !== key) return;
    const now = performance.now();
    if (completed && holdComplete(now)) {
      enterHome();
      return;
    }
    intro.classList.remove('holding');
    updatePressure(now);
    releasedStrength = max(impactStrength(), hardness);
    releasedAt = max(now, pressedAt + impactDuration);
    input = null;
    schedule();
  }

  control.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    control.setPointerCapture(event.pointerId);
    const bounds = canvas.getBoundingClientRect();
    const angle = Math.atan2(event.clientY - bounds.top - bounds.height / 2,
      event.clientX - bounds.left - bounds.width / 2);
    press(event.pointerId, angle);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
    control.addEventListener(type, (event) => release(event.pointerId, type === 'pointerup'));
  });
  control.addEventListener('contextmenu', (event) => event.preventDefault());
  // Fragment navigation and orientation changes can move focus back to the body.
  document.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    if (event.target !== control && (!intro.open || event.target === pause)) return;
    event.preventDefault();
    if (!event.repeat) press(event.key);
  });
  document.addEventListener('keyup', (event) => release(event.key, true));
  control.addEventListener('click', (event) => {
    if (event.detail === 0 && input === null) {
      press('click');
      // Assistive technology can activate the button without a pointer or keydown.
      if (!intro.open) release('click');
    }
  });
  const cancelPress = () => release(input);
  control.addEventListener('blur', cancelPress);
  window.addEventListener('blur', cancelPress);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelPress();
    else schedule();
  });

  function setPaused(value) {
    paused = value;
    pause.classList.toggle('paused', paused);
    pause.setAttribute('aria-label', paused ? '자동 회전 재생' : '자동 회전 일시 정지');
    schedule();
  }

  function syncMotion() {
    reduced = reduceMotion.matches;
    setPaused(reduced);
  }

  pause.addEventListener('click', () => setPaused(!paused));
  reduceMotion.addEventListener('change', syncMotion);
  const sectionLink = location.hash !== '#home' && document.getElementById(location.hash.slice(1));
  if (!sectionLink && intro.showModal) {
    hint.textContent = entryHints.idle;
    intro.append(figure);
    intro.addEventListener('cancel', (event) => {
      event.preventDefault();
      cancelPress();
    });
    intro.showModal();
  }
  lightStudio();
  if (gl) {
    try {
      renderSurface = createRenderer();
      canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
      canvas.addEventListener('webglcontextrestored', () => {
        renderSurface = createRenderer();
        draw(time, hardness, 0);
      });
    } catch (error) {
      // A canvas with an existing WebGL context cannot switch to Canvas 2D.
      console.warn('WebGL 초기화 실패, Canvas 2D로 전환합니다.', error);
      const replacement = canvas.cloneNode(false);
      canvas.replaceWith(replacement);
      canvas = replacement;
      gl = null;
    }
  }
  const context = gl ? null : canvas.getContext('2d');
  new ResizeObserver(() => {
    if (entering) return;
    resize();
    schedule();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  }).observe(canvas);

  resize();
  drawMeshStudy();
  setPaused(paused);
})();
