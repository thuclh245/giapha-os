"use client";
import { useEffect, useRef } from "react";
import s from "./Nha.module.css";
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

const village = `
// Tứ giác xiên theo vải. Mép trái nằm sau cán, mép phải tan vào trời.
vec2 flag(vec2 p, float phase) {
  float u = p.x/130.;
  float m = smoothstep(0.,1.,u)*band(u,0.,1.14,.16)
    *band(p.y-35.*u,-24.,126.-27.*u,19.);
  float a = 31.*t-6.*u+p.y*.012+phase;
  return m*vec2(2.5*sin(a+.9),4.8*sin(a)+1.1*sin(53.*t-10.*u));
}
void main() {
  vec2 p = uv*size, d = vec2(0.);
  float light = 0.;
  if (p.y < 335.) {
    float sky = oval(p,395.,167.,610.,172.);
    float dragon = oval(p,941.,193.,290.,105.)
      * (1.-smoothstep(238.,252.,p.y));
    d += sky*vec2(8.*sin(3.*t+p.y*.009),1.7*sin(5.*t+p.x*.005));
    d += dragon*vec2(7.*sin(5.*t),3.6*sin(9.*t-p.x*.009));
  }
  if (p.x > 950. && p.y < 405.) {
    float leaves = oval(p,1270.,72.,320.,132.)+oval(p,1580.,275.,118.,82.);
    d += leaves*vec2(1.4*sin(17.*t+p.x*.023),1.1*sin(21.*t+p.y*.027+p.x*.04));
    float roots = oval(p,1459.,252.,39.,97.)+oval(p,1698.,297.,83.,78.);
    d.x += roots*1.7*sin(14.*t+p.y*.014+p.x*.05);
  }
  if (p.y > 320. && p.y < 545.) {
    float roof = smoothstep(840.,848.,p.x)*(1.-smoothstep(438.,448.,p.y));
    d += flag(p-vec2(732.,357.),0.)*(1.-roof)*(1.-smoothstep(858.,866.,p.x));
    d += flag(p-vec2(1692.,396.),.83);
    d += .30*flag((p-vec2(804.,485.))/.32,.45);
    d += .32*flag((p-vec2(1631.,482.))/.32,1.2);
  }
  light += oval(p,633.,507.,85.,105.)*(.044+.042*sin(13.*t));
  if (p.x < 550. && p.y > 665.) {
    float river = max(oval(p,402.,791.,53.,36.),oval(p,449.,755.,85.,17.));
    river = max(river,oval(p,485.,723.,45.,15.));
    float glint = sin(p.y*1.37+37.*t+p.x*.047)*sin(p.x*.21-23.*t+p.y*.5);
    d.y += river*.66*glint;
    light += river*(.19*smoothstep(.29,.95,glint)-.023);
  }
  d *= smoothstep(0.,12.,min(p.x,p.y));
  color = vec4(texture(painting,uv+d/size).rgb + light*vec3(1.,.83,.55),1.);
}`;

type Layout = { width: number; height: number; crop: number[] };
function renderer(gl: WebGL2RenderingContext, image: HTMLImageElement) {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, common + village],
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
      gl.getProgramInfoLog(program) ||
        "Không khởi tạo được hiệu ứng phong cảnh",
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

function canhDong(host: HTMLDivElement, src: string) {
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
    const ratio = width / height / (image.naturalWidth / image.naturalHeight);
    const w = Math.min(1, ratio);
    const h = Math.min(1, 1 / ratio);
    const x = parseFloat(getComputedStyle(host).backgroundPositionX) / 100;
    const scale = Math.min(
      devicePixelRatio,
      2,
      image.naturalWidth / width,
      image.naturalHeight / height,
    );
    layout = {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
      crop: [(1 - w) * x, (1 - h) / 2, w, h],
    };
  }
  let visible = false,
    ready = false,
    lost = false,
    draw: ReturnType<typeof renderer> | null = null;
  let frame = 0,
    last: number | null = null;
  canvas.style.visibility = "hidden";
  host.append(canvas);

  function tick(now: number) {
    if (!draw) return;
    frame = 0;
    if (last === null || now - last >= 1000 / 30 - 0.1) {
      if (last !== null)
        seconds = (seconds + Math.min(80, now - last) / 1000) % loop;
      last = now;
      draw(seconds, layout);
      layout = null;
      if (canvas.style.visibility !== "visible")
        canvas.style.visibility = "visible";
    }
    if (!fixed) frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    last = null;
    if (
      !ready ||
      lost ||
      !visible ||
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
        draw = renderer(gl, image);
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

  return () => {
    ready = false;
    image.onload = null;
    cancelAnimationFrame(frame);
    observer.disconnect();
    resize.disconnect();
    document.removeEventListener("visibilitychange", sync);
    document.removeEventListener("nghi", sync);
    calm.removeEventListener("change", sync);
    canvas.remove();
  };
}
export default function PhongCanh() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (host.current)
      return canhDong(host.current, "/giao-dien/trang-chu/lang.webp");
  }, []);
  return <div ref={host} className={s.landscape} aria-hidden="true" />;
}
