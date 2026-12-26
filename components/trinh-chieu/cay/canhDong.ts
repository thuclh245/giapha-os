// UV là tỉ lệ trên toàn tranh. Đo mặt nạ và biên độ trên hệ 1920 × 1080.
// Mọi tần số là bội nguyên của một vòng trong 120 giây.
const loop = 120;
const vertex = `#version 300 es
uniform vec4 crop;
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = crop.xy + crop.zw * vec2(p.x, 1. - p.y);
  gl_Position = vec4(2.*p-1., 0., 1.);
}`;

const common = `#version 300 es
precision highp float;
uniform sampler2D painting;
uniform float t;
in vec2 uv;
out vec4 color;
const vec2 size = vec2(1920.,1080.);
float oval(vec2 p, float x, float y, float w, float h) {
  vec2 q = (p-vec2(x,y))/vec2(w,h);
  return 1.-smoothstep(.12,1.,dot(q,q));
}
float band(float x, float a, float b, float feather) {
  return smoothstep(a,a+feather,x)*(1.-smoothstep(b-feather,b,x));
}
`;

const temple = `
float smoke(vec2 q, float phase) {
  float h = -q.y/138.;
  if (h <= 0. || h >= 1. || abs(q.x)>54.) return 0.;
  float wave = 11.*h-19.*t+phase;
  float x = q.x - h*(17.*sin(wave)+8.*sin(18.*h-27.*t));
  float w = 1.7+6.*h;
  float a = x/w, b = (x+11.*h*cos(wave+.8))/(w*2.);
  return band(h,0.,1.,.14)*(1.-h*h)*(.72+.28*sin(17.*h-31.*t))
    *(.31*exp(-a*a)+.16*exp(-b*b));
}
void main() {
  vec2 p = uv*size, d = vec2(0.);
  float side = p.x < 960. ? 1. : -1.;
  vec2 q = vec2(min(p.x,1920.-p.x),p.y);
  float phase = side*.68;
  float glow = oval(p,960.,108.,198.,138.)*(.045+.043*sin(11.*t));
  if (q.y < 150.) {
    float hair = oval(q,668.,57.,104.,51.)+oval(q,729.,52.,47.,43.);
    float beard = oval(q,848.,94.,40.,27.);
    d.y = (hair*1.35+beard*2.25)*sin(19.*t+q.x*.043+phase);
    d.x = side*(hair+beard)*sin(13.*t+q.y*.063+phase);
  }
  d *= smoothstep(0.,12.,p.y);
  vec3 base = texture(painting,uv+d/size).rgb;
  float haze = smoke(q-vec2(231.,385.),phase);
  color = vec4(mix(base,vec3(1.,.97,.91),haze)+glow*vec3(1.,.78,.38),1.);
}`;

function renderer(
  gl: WebGL2RenderingContext,
  image: HTMLImageElement,
  scene: string,
) {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, common + scene],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw Error(
      gl
        .getAttachedShaders(program)!
        .map((s) => gl.getShaderInfoLog(s))
        .join("\n") + gl.getProgramInfoLog(program),
    );
  }
  gl.useProgram(program);
  const time = gl.getUniformLocation(program, "t");
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  if (gl.getError() !== gl.NO_ERROR)
    throw Error("Không tải được tranh lên GPU");
  const crop = gl.getUniformLocation(program, "crop");
  return (seconds: number, layout: Layout | null) => {
    if (layout) {
      if (gl.canvas.width !== layout.width) gl.canvas.width = layout.width;
      if (gl.canvas.height !== layout.height) gl.canvas.height = layout.height;
      gl.viewport(0, 0, layout.width, layout.height);
      gl.uniform4fv(crop, layout.crop);
    }
    gl.uniform1f(time, (seconds * 2 * Math.PI) / loop);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// CSS làm mờ hẳn tranh từ 83% trở xuống nên không vẽ phần đó. Vẽ cả sẽ tràn đáy khung,
// một số máy khi ấy cắt nhầm mép trên của tranh. Khớp với .paint canvas { height: 84% }.
const shown = 0.84;
type Layout = { width: number; height: number; crop: number[] };
export function canhDong(host: HTMLElement, src: string) {
  const canvas = document.createElement("canvas");
  const image = new Image();
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const param = new URLSearchParams(location.search).get("giay");
  const fixed = param !== null && Number.isFinite(Number(param));
  let seconds = fixed ? ((Number(param) % loop) + loop) % loop : 0;
  let layout: Layout | null = null;
  function measure() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(
      devicePixelRatio,
      2,
      image.naturalWidth / width,
      image.naturalHeight / height,
    );
    layout = {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * shown * scale)),
      crop: [0, 0, 1, shown],
    };
  }
  let visible = false,
    ready = false,
    lost = false,
    draw: ReturnType<typeof renderer> | null = null;
  let frame = 0,
    last: number | null = null,
    moving = 0;
  canvas.style.visibility = "hidden";
  host.append(canvas);

  function tick(now: number) {
    frame = 0;
    if (last === null || now - last >= 1000 / 30 - 0.1) {
      if (last !== null)
        seconds = (seconds + Math.min(80, now - last) / 1000) % loop;
      last = now;
      draw?.(seconds, layout);
      layout = null;
      if (canvas.style.visibility !== "visible")
        canvas.style.visibility = "visible";
    }
    if (!fixed) frame = requestAnimationFrame(tick);
  }

  let paused = false;
  function sync() {
    cancelAnimationFrame(frame);
    last = null;
    if (
      paused ||
      !ready ||
      lost ||
      !visible ||
      moving ||
      document.hidden ||
      calm.matches ||
      document.documentElement.dataset.nghi
    ) {
      if (lost || calm.matches) canvas.style.visibility = "hidden";
      return;
    }
    if (!draw) {
      const gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
      });
      if (!gl) return;
      try {
        draw = renderer(gl, image, temple);
      } catch (error) {
        console.warn(error);
        ready = false;
        return;
      }
    }
    measure();
    if (layout) frame = requestAnimationFrame(tick);
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    lost = true;
    draw = null;
    sync();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    ready = image.naturalWidth > 0;
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("nghi", sync);
  calm.addEventListener("change", sync);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(host);
  const resize = new ResizeObserver(sync);
  image.onload = () => {
    // CSS căn cả tranh như nền tĩnh. Giới hạn ở độ phân giải gốc kể cả khi phóng cây.
    resize.observe(host);
    ready = true;
    sync();
  };
  image.src = src;

  return {
    dispose() {
      ready = false;
      image.onload = null;
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("nghi", sync);
      calm.removeEventListener("change", sync);
      clearTimeout(moving);
      cancelAnimationFrame(frame);
      canvas.remove();
    },
    pause(value: boolean) {
      paused = value;
      sync();
    },
    pauseWhileMoving() {
      clearTimeout(moving);
      cancelAnimationFrame(frame);
      moving = window.setTimeout(() => {
        moving = 0;
        sync();
      }, 150);
    },
  };
}
