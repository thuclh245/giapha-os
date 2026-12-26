"use client";
import Image from "next/image";
import { useId, useLayoutEffect, useMemo, useRef } from "react";
import type { Person, Relationship } from "@/types";
import { cloud } from "../../pha-he/cloud";
import { forest } from "../../pha-he/layout";
import shared from "../../pha-he/tree.module.css";
import { canhDong } from "./canhDong";
import { compose, tourPlan, tourShot, tvCamera } from "./layout";
import s from "./tree.module.css";

export default function Hall({
  persons,
  relationships,
  slide = 0,
  paused = false,
}: {
  persons: Person[];
  relationships: Relationship[];
  canEdit: boolean;
  slide?: number;
  paused?: boolean;
}) {
  const data = useMemo(
    () => forest(persons, relationships, null),
    [persons, relationships],
  );
  const plan = useMemo(() => tourPlan(data.roots), [data]);
  const shot = tourShot(plan, slide);
  const tree = useMemo(() => compose(data, shot), [data, shot]);
  const prefix = useId().replace(/[^a-z0-9_-]/gi, "");
  const clouds = useMemo(
    () =>
      tree.nodes.map(({ box }, i) => ({
        __html: cloud(box, "tv" + prefix + "_" + i),
      })),
    [tree, prefix],
  );
  const painting = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof canhDong> | null>(null);
  const world = useRef<HTMLDivElement>(null);
  const sign = useRef<HTMLElement>(null);
  const { nodes, levels, hall, overview } = tree;

  useLayoutEffect(() => {
    const effect = canhDong(
      painting.current!,
      "/giao-dien/pha-he/to-duong.webp",
    );
    scene.current = effect;
    return () => effect.dispose();
  }, []);
  useLayoutEffect(() => scene.current?.pause(paused), [paused]);
  useLayoutEffect(() => {
    // app/layout.tsx đặt tiêu đề từ config.siteName trên máy chủ.
    const surname = document.title.match(
      /^(?:Gia phả (?:dòng )?(?:họ )?|Họ )(.+)$/iu,
    )?.[1];
    if (surname && surname !== "OS")
      sign.current!.textContent = "HỌ " + surname.toLocaleUpperCase("vi");
  }, [data]);
  useLayoutEffect(() => {
    const layer = world.current!;
    const frame = layer.parentElement!;
    const labels = frame.querySelectorAll("li");
    const names = layer.querySelectorAll<HTMLElement>("b");
    function fit() {
      const widths = Array.from(names, (n) =>
        Math.min(1, n.parentElement!.clientWidth / n.offsetWidth),
      );
      names.forEach(
        (n, i) => (n.style.transform = "scaleX(" + widths[i] + ")"),
      );
    }
    function draw() {
      if (!frame.clientWidth || !frame.clientHeight) return;
      const { x, y, k, font } = tvCamera(tree, frame.clientWidth, frame.clientHeight);
      layer.style.transform = `translate3d(${x}px,${y}px,0) scale(${k})`;
      layer.style.fontSize = font + "px";
      labels.forEach(
        (el, i) =>
          (el.style.transform = "translateY(" + (y + k * levels[i]) + "px)"),
      );
      fit();
      scene.current?.pauseWhileMoving();
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(frame);
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [tree, levels]);

  const root = shot?.root;
  const first =
    nodes[0].group?.people[0].generation ??
    Math.max(1, shot?.parent.depth ?? 1);
  return (
    <div className={s.stage} inert data-branch={!!shot}>
      {data.roots.length > 1 && (
        <strong className={s.branch}>
          {root ? `Chi ${root.branch} · ${root.people[0].full_name}` : "Cả họ"}
        </strong>
      )}
      <div className={s.frame}>
        <div ref={world} className={s.world}>
          <div
            className={s.temple}
            style={{ width: hall, left: -hall / 2 }}
            aria-hidden
          >
            <div className={s.paint} ref={painting} />
            <strong ref={sign}>
              {data.surname
                ? "HỌ " + data.surname.toLocaleUpperCase("vi")
                : "TỪ ĐƯỜNG"}
            </strong>
            <span>
              Cây
              <br />
              có
              <br />
              cội
            </span>
            <span>
              Nước
              <br />
              có
              <br />
              nguồn
            </span>
          </div>
          <svg aria-hidden className={s.lines}>
            {tree.paths.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
          {nodes.map(({ box: b, x, y, group }, i) => (
            <div
              key={group?.people[0].id ?? "to"}
              className={shared.box}
              style={{ left: x - b.w / 2, top: y, width: b.w, height: b.h }}
            >
              {overview && group && !group.parent && (
                <span className={s.caption}>
                  Chi {group.branch} · {group.count + group.people.length} người
                </span>
              )}
              <div aria-hidden dangerouslySetInnerHTML={clouds[i]} />
              {b.rows.map((r) => (
                <span
                  key={r.person?.id ?? r.title}
                  className={shared.name}
                  style={{
                    top: r.top,
                    left: b.inset + r.left,
                    width: b.w - 2 * b.inset - r.left - b.pad,
                    color: r.ink,
                    fontSize: "inherit",
                    lineHeight: r.height + "px",
                  }}
                >
                  {r.sen && (
                    <span
                      className={shared.icon}
                      style={{ left: -r.left - r.icon * 0.28, width: r.icon }}
                    >
                      <Image
                        src="/giao-dien/pha-he/sen.webp"
                        unoptimized
                        loading="eager"
                        width={384}
                        height={336}
                        alt=""
                      />
                    </span>
                  )}
                  <b>{r.name}</b>
                </span>
              ))}
            </div>
          ))}
        </div>
        <ol aria-hidden>
          {levels.map((_, i) => (
            <li key={i}>Đời {first + i}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
