"use client";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import type { Person, Relationship } from "@/types";
import { useMemberListView } from "@/context/MemberListContext";
import { useXacNhan } from "../chung/HopThoai";
import ViewToggle from "../ViewToggle";
import ChanDung from "../chung/ChanDung";
import { prepareCopy } from "./saveTree";
import Portrait from "./Portrait";
import { familyRole, yearLine, forest, matches, parentIds } from "./layout";
import { chart, type Frame, type Node } from "./chart";
import { cloud } from "./cloud";
import { viewport, type Snapshot, type Anchor } from "./viewport";
import BoLoc from "./BoLoc";
import { loc, loai, ten, type Loai } from "./loc";
import CuTo from "./CuTo";
import s from "./tree.module.css";

import { tinhTrang } from "@/utils/deceased";
import { dauChi } from "@/utils/lineage";
import { homNayVN } from "@/utils/lich-viet/viec-ho";

const labels = { song: "Còn sống", mat: "Đã mất", "chua-ro": "Chưa rõ" };
function watchYear(update: () => void) {
  const timer = window.setInterval(update, 60000);
  return () => clearInterval(timer);
}

export default function Hall({
  persons,
  relationships,
  canEdit,
}: {
  persons: Person[];
  relationships: Relationship[];
  canEdit: boolean;
}) {
  const { showAvatar, setMemberModalId, setView } = useMemberListView();
  const params = useSearchParams();

  const photos = params.get("anh") === "1";
  const ids = useMemo(() => new Set(persons.map((p) => p.id)), [persons]);
  const id = params.get("id");
  const target = id && ids.has(id) ? id : null;
  const root = params.get("rootId");
  const whole = useMemo(
    () => forest(persons, relationships, null),
    [persons, relationships],
  );
  const branches = whole.roots;
  const selectedRoot = target
    ? !whole.owner.has(target) && !whole.founders.some((p) => p.id === target)
      ? target
      : null
    : root && ids.has(root)
      ? root
      : null;
  const data = useMemo(
    () => (selectedRoot ? forest(persons, relationships, selectedRoot) : whole),
    [persons, relationships, selectedRoot, whole],
  );
  const { roots, founders, unlinked } = data;
  const requestedBranch = branches.find(
    (g) => String(g.branch) === params.get("chi"),
  )?.branch ?? 0;
  const branch = requestedBranch && target
    ? (whole.owner.get(target)?.branch ?? 0)
    : requestedBranch;
  const scope = roots.find((g) => g.branch === branch);
  const surname = whole.surname ?? data.surname;
  const frame = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null),
    map = useRef<HTMLButtonElement>(null),
    marks = useRef<HTMLDivElement>(null),
    region = useRef<HTMLElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const camera = useRef<ReturnType<typeof viewport> | null>(null);
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [hoi, hop] = useXacNhan();
  const [query, search] = useState("");
  const [size, setSize] = useState<{
    frame: Frame;
    measure: (s: string, f: number) => number;
  }>();
  useLayoutEffect(() => {
    const el = frame.current!;
    const ctx = document.createElement("canvas").getContext("2d")!;
    const font = getComputedStyle(el).getPropertyValue("--serif");
    const widths = new Map<string, number>();
    const measure = (s: string, f: number) => {
      const key = f + ":" + s;
      const cached = widths.get(key);
      if (cached !== undefined) return cached;
      ctx.font = "700 " + f + "px " + font;
      ctx.fontKerning = "none";
      const width = ctx.measureText(s).width;
      widths.set(key, width);
      return width;
    };
    const resize = new ResizeObserver(() => {
      const W = el.clientWidth,
        H = el.clientHeight,
        mobile = W <= 680;
      if (W && H)
        setSize({
          frame: { W, H, mobile, left: mobile ? 46 : 64, top: 10 },
          measure,
        });
    });
    let live = true;
    document.fonts
      .load("700 32px " + font, "Họ Lê Huy Đệ")
      .catch(() => [])
      .then(() => {
        if (live) resize.observe(el);
      });
    return () => {
      live = false;
      resize.disconnect();
    };
  }, []);
  const max =
    scope?.generations ?? Math.max(1, ...roots.map((g) => g.generations));
  const value = params.get("doi") ?? "";
  const requested = /^\d+$/.test(value) ? Number(value) : 0;
  const depth = Math.min(
    max,
    Math.max(
      Number.isInteger(requested) && requested > 0
        ? requested
        : size?.frame.mobile
          ? 2
          : 3,
      target ? (data.owner.get(target)?.depth ?? 0) + 1 : 1,
    ),
  );
  const expanded = params.get("mo") ?? "";
  const open = useMemo(
    () => new Set(expanded.split(",").filter(Boolean)),
    [expanded],
  );
  const types = useMemo(() => {
    const present = new Set(persons.map(loai));
    return (Object.keys(ten) as Loai[]).filter((t) => present.has(t));
  }, [persons]);
  const hien = params.get("hien");
  const selectedTypes = useMemo(() => {
    const values = hien?.split(",");
    const active = types.filter((t) => values?.includes(t));
    return new Set(active.length === types.length ? [] : active);
  }, [types, hien]);
  const filtered = useMemo(
    () => loc(data, selectedTypes, depth, open),
    [data, selectedTypes, depth, open],
  );
  const pendingAnchor = useRef<Anchor | null>(null);
  const previous = useRef<Snapshot | null>(null);
  const lastButton = useRef<HTMLElement | null>(null);
  const focusResult = useRef<string | null>(null);
  function toggle(n: Node) {
    const anchor = camera.current?.anchor(n);
    if (!anchor) return;
    const next = new Set(open);
    if (!next.delete(anchor.id)) next.add(anchor.id);
    const url = new URL(location.href);
    if (next.size) url.searchParams.set("mo", [...next].join(","));
    else url.searchParams.delete("mo");
    url.searchParams.set("doi", String(depth));
    pendingAnchor.current = anchor;
    history.pushState(null, "", url);
  }
  function navigate(n?: number, person?: Person, from?: string, level = depth) {
    const url = new URL(location.href);
    for (const key of ["chi", "id", "rootId", "mo"])
      url.searchParams.delete(key);
    if (n) url.searchParams.set("chi", String(n));
    if (person) {
      const type = loai(person);
      url.searchParams.set("id", person.id);
      if (
        selectedTypes.size &&
        type &&
        !selectedTypes.has(type) &&
        !whole.founders.includes(person) &&
        !branches.some((g) => g.people[0] === person)
      )
        url.searchParams.delete("hien");
    }
    if (from) url.searchParams.set("rootId", from);
    url.searchParams.set("doi", String(level));
    history.pushState(null, "", url);

    search("");
  }
  function level(d: number) {
    navigate(
      scope?.branch,
      undefined,
      selectedRoot ?? undefined,
      Math.max(1, Math.min(max, d)),
    );
  }
  const results = useMemo(
    () => (query.trim() ? persons.filter((p) => matches(p, query)) : []),
    [persons, query],
  );
  const parents = useMemo(() => parentIds(relationships), [relationships]);

  const tree = useMemo(
    () =>
      size && roots.length
        ? chart(
            filtered,
            filtered.roots.find((g) => g.branch === branch),
            depth,
            size.measure,
            open,
            size.frame,
            showAvatar,
            parents,
            branches,
            photos,
          )
        : null,
    [
      size,
      roots,
      filtered,
      branch,
      depth,
      open,
      showAvatar,
      parents,
      branches,
      photos,
    ],
  );
  useLayoutEffect(() => {
    if (!tree || !size) return;
    const view = viewport(
      frame.current!,
      world.current!,
      map.current!,
      marks.current!,
      region.current!,
      tree,
      size.frame,
      target,
      pendingAnchor.current ?? undefined,
      previous.current,
    );
    previous.current = null;
    pendingAnchor.current = null;
    camera.current = view;
    if (target && focusResult.current === target) {
      world
        .current!.querySelector<HTMLButtonElement>(
          `[data-person="${CSS.escape(target)}"]`,
        )
        ?.focus({ preventScroll: true });
      focusResult.current = null;
    } else if (
      lastButton.current &&
      !lastButton.current.isConnected &&
      document.activeElement === document.body
    ) {
      frame.current?.focus({ preventScroll: true });
    }
    return () => {
      previous.current = view.snapshot();
      view.dispose();
      camera.current = null;
    };
  }, [size, tree, target]);
  const clouds = useMemo(
    () =>
      photos
        ? null
        : tree?.nodes.map((n, i) => cloud(n.box, "cloud" + prefix + "_" + i)),
    [tree, prefix, photos],
  );
  const nodes = tree?.nodes ?? [];
  const selected = nodes.find((n) =>
    n.box.rows.some((r) => r.person?.id === target),
  );
  // Bấm lại đúng người đang chọn thì vẫn đưa họ về giữa màn hình.
  useEffect(() => {
    const again = () =>
      selected &&
      camera.current?.center(
        selected,
        selected.box.rows.findIndex((r) => r.person?.id === target),
      );
    window.addEventListener("xem-tren-cay", again);
    return () => window.removeEventListener("xem-tren-cay", again);
  }, [selected, target]);
  let highlight = "";
  for (let n = selected; n; n = n.parent) highlight += n.link ?? "";
  function find(p: Person) {
    search("");
    const g = whole.owner.get(p.id);
    if (target === p.id && selected && !filtered.dim?.has(p.id))
      return camera.current?.center(
        selected,
        selected.box.rows.findIndex((r) => r.person === p),
      );
    focusResult.current = p.id;
    navigate(
      scope && g ? g.branch : undefined,
      p,
      undefined,
      Math.max(depth, (g?.depth ?? 0) + 1),
    );
  }
  function detail(p: Person) {
    const g = whole.owner.get(p.id);
    if (!g?.branch)
      return whole.founders.includes(p) ? "Cụ tổ chung" : "Chưa nối quan hệ";
    const parent = g.parent?.people
      .filter((a) => parents.get(p.id)?.has(a.id))
      .map((a) => a.full_name)
      .join(" và ");
    return [
      branches.length > 1 && "Chi " + g.branch,
      "đời " + (p.generation ?? g.depth + 1),
      parent && "con " + parent,
      g.people[0] !== p && "bạn đời của " + g.people[0].full_name,
    ]
      .filter(Boolean)
      .join(", ");
  }
  const year = useSyncExternalStore(
    watchYear,
    () => homNayVN().getFullYear(),
    () => null,
  );
  const statuses = useMemo(
    () => new Map(persons.map((p) => [p.id, tinhTrang(p, year ?? Infinity)])),
    [persons, year],
  );
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!world.current || busy || !tree) return;
    setBusy(true);
    const source = world.current;
    const sheet = document.createElement("div");
    const away = document.createElement("div");
    try {
      const { toBlob } = await import("html-to-image");
      if (world.current !== source || !source.isConnected) return;

      const { hall, root } = tree;
      const left = Math.min(0, root.x - hall / 2) - 24;
      const width = Math.ceil(
        Math.max(tree.width, root.x + hall / 2) - left + 24,
      );
      const height = Math.ceil(Math.max(tree.height, (hall * 9) / 16 + 9) + 24);
      const copy = source.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[data-ghost]").forEach((el) => el.remove());
      copy.style.cssText = "transform:none;left:" + -left + "px";
      // Tách SVG để giữ tham chiếu dải màu và đường cắt khi sao chép.
      copy.querySelectorAll("svg").forEach((svg) => {
        const img = document.createElement("img");
        img.width = svg.width.baseVal.value;
        img.height = svg.height.baseVal.value;
        img.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(new XMLSerializer().serializeToString(svg));
        svg.replaceWith(img);
      });
      sheet.className = s.sheet;
      sheet.style.cssText =
        "position:relative;width:" +
        width +
        "px;height:" +
        height +
        "px;overflow:hidden";
      away.style.cssText = `position:absolute;top:0;left:${-width - 100}px`;
      away.setAttribute("aria-hidden", "true");
      away.inert = true;
      away.append(sheet);
      sheet.append(copy);
      world.current.parentElement!.append(away);
      await Promise.all([document.fonts.ready, prepareCopy(copy)]);
      const blob = await toBlob(sheet, {
        width,
        height,
        pixelRatio: Math.min(
          2,
          16000 / Math.max(width, height),
          Math.sqrt(32000000 / (width * height)),
        ),
      });
      if (!blob) throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "gia-pha.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      void hoi({
        ten: "Chưa lưu được ảnh",
        noi: "Bạn thử lại nhé.",
        nut: "Đóng",
        chiBao: true,
      });
    } finally {
      away.remove();
      setBusy(false);
    }
  }

  return (
    <>
      <div
        className={s.stage}
        onKeyDown={(e) => {
          if (
            e.target instanceof HTMLInputElement ||
            e.altKey ||
            e.ctrlKey ||
            e.metaKey
          )
            return;
          if (e.key === "[" || e.key === "]")
            level(depth + (e.key === "]" ? 1 : -1));
        }}
      >
        <div className={s.tools}>
          <BoLoc
            from={
              selectedRoot
                ? persons.find((p) => p.id === selectedRoot)?.full_name
                : undefined
            }
            branch={scope?.branch}
            branches={branches.map((g) => g.branch)}
            depth={depth}
            max={max}
            types={types}
            selected={selectedTypes}
            navigate={navigate}
            level={level}
          />
          {!!persons.length && (
            <form
              className={s.search}
              onBlur={(e) => {
                if (
                  e.relatedTarget &&
                  !e.currentTarget.contains(e.relatedTarget)
                )
                  search("");
              }}
              onSubmit={(e) => {
                e.preventDefault();
                if (results.length === 1) find(results[0]);
                else
                  e.currentTarget
                    .querySelector<HTMLButtonElement>("div button")
                    ?.focus();
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  search("");
                  e.currentTarget.querySelector("input")?.focus();
                }
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const items = Array.from(
                    e.currentTarget.querySelectorAll<HTMLElement>(
                      "input,button",
                    ),
                  );
                  const i = items.indexOf(e.target as HTMLElement);
                  items[
                    (i + items.length + (e.key === "ArrowDown" ? 1 : -1)) %
                      items.length
                  ]?.focus();
                }
              }}
            >
              <input
                type="search"
                aria-label="Tìm tên"
                placeholder="Tìm tên"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {query.trim() && (
                <div>
                  {results.length
                    ? results.map((p) => (
                        <section key={p.id}>
                          <button type="button" onClick={() => find(p)}>
                            <b>{p.full_name}</b> {p.birth_year}
                            <span className="block">{detail(p)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(undefined, undefined, p.id)}
                          >
                            Xem từ người này
                          </button>
                        </section>
                      ))
                    : "Không tìm thấy ai."}
                </div>
              )}
            </form>
          )}

          <button
            className={s.photos}
            onClick={() => {
              const url = new URL(location.href);
              if (photos) url.searchParams.delete("anh");
              else url.searchParams.set("anh", "1");
              history.pushState(null, "", url);
            }}
          >
            {photos ? "Thu gọn" : "Hiện ảnh"}
          </button>
          <div className={s.zoom}>
            <button
              aria-label="Thu nhỏ"
              onClick={() => camera.current?.zoom(0.8)}
            >
              −
            </button>
            <button
              aria-label="Phóng to"
              onClick={() => camera.current?.zoom(1.25)}
            >
              +
            </button>
            <button onClick={() => camera.current?.home()}>Toàn cảnh</button>
          </div>
        </div>
        <div
          className={s.frame}
          onFocus={(e) => {
            lastButton.current = e.target;
          }}
          onDragStart={(e) => e.preventDefault()}
          ref={frame}
          tabIndex={0}
          role="region"
          aria-label="Sơ đồ gia phả, dùng phím mũi tên để di chuyển"
        >
          <button className={s.skip} onClick={() => setView("list")}>
            Chuyển sang danh sách
          </button>

          {tree ? (
            <>
              <div className={s.world} ref={world}>
                <div
                  aria-hidden
                  data-hall=""
                  className={s.hall}
                  style={{
                    width: tree.hall,
                    height: (tree.hall * 9) / 16,
                    left: tree.root.x - tree.hall / 2,
                  }}
                >
                  <div />
                  <strong>
                    {surname
                      ? `HỌ ${surname.toLocaleUpperCase("vi")}`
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

                <div data-lines="" className={s.lines} key={tree.paths}>
                  <svg
                    width={tree.width}
                    height={tree.height}
                    fill="none"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden
                  >
                    <path d={tree.paths} stroke="#88532b" />
                    <path d={tree.trunks} stroke="#b56512" />
                    {highlight && (
                      <path d={highlight} stroke="#8c2019" strokeWidth="6" />
                    )}
                  </svg>
                </div>
                {nodes.map((n, i) => {
                  const b = n.box;
                  const mixed =
                    photos &&
                    b.rows.some((r) => r.card?.red !== b.rows[0].card?.red);
                  return (
                    <div
                      data-family=""
                      className={s.family}
                      key={n.group?.people[0].id ?? "founders"}
                      style={{
                        width: n.w,
                        height: n.height,
                        transform:
                          "translate(" + (n.x - n.w / 2) + "px," + n.y + "px)",
                      }}
                    >
                      {!!n.branch && (
                        <aside className={s.branch}>Chi {n.branch}</aside>
                      )}
                      <div
                        className={s.box}
                        data-card={
                          photos && !mixed
                            ? String(b.rows[0].card!.red)
                            : undefined
                        }
                        style={{ left: b.x, width: b.w, height: b.h }}
                      >
                        {clouds && (
                          <div
                            aria-hidden
                            dangerouslySetInnerHTML={{
                              __html: clouds[i],
                            }}
                          />
                        )}
                        {b.rows.map((r, j) => {
                          const p = r.person,
                            status = p && statuses.get(p.id);
                          return (
                            <button
                              key={p?.id ?? r.title}
                              className={photos ? s.photo : s.name}
                              data-gender={
                                photos ? (r.female ? "nu" : "nam") : undefined
                              }
                              data-card={
                                mixed ? String(r.card!.red) : undefined
                              }
                              data-person={p?.id}
                              data-faded={r.faded || undefined}
                              data-founder={r.title}
                              data-selected={
                                !!p && p.id === (target ?? selectedRoot)
                              }
                              disabled={!p && !canEdit}
                              aria-label={[
                                r.name,
                                r.title ?? (p && familyRole(p)),
                                n.doi
                                  ? "Đời " + (p?.generation ?? n.doi)
                                  : "Đời tổ",
                                status &&
                                  status !== "chua-ro" &&
                                  labels[status],
                                p && yearLine(p),
                                r.faded && "đang được lọc bớt",
                                !p && canEdit && "Bấm để ghi tên",
                              ]
                                .filter(Boolean)
                                .join(", ")}
                              style={{
                                top: r.top,
                                left: b.inset + r.left,
                                width:
                                  r.card?.width ??
                                  b.w - 2 * b.inset - r.left - b.pad,
                                color: r.ink,
                                fontSize: r.font,
                                lineHeight: r.card ? "26px" : r.height + "px",
                              }}
                              onFocus={(e) => {
                                if (e.currentTarget.matches(":focus-visible"))
                                  camera.current?.center(n, j);
                              }}
                              onClick={() =>
                                p
                                  ? setMemberModalId(p.id)
                                  : dialog.current?.showModal()
                              }
                            >
                              {!!r.icon && (
                                <span
                                  className={s.icon}
                                  style={{
                                    left: -r.left - r.icon * 0.28,
                                    width: r.icon,
                                  }}
                                >
                                  {r.sen ? (
                                    <Image
                                      src="/giao-dien/pha-he/sen.webp"
                                      unoptimized
                                      loading="eager"
                                      width={384}
                                      height={336}
                                      alt=""
                                    />
                                  ) : (
                                    p && <Portrait person={p} />
                                  )}
                                </span>
                              )}
                              {r.card ? (
                                <>
                                  <ChanDung
                                    person={
                                      p ?? {
                                        id: r.title!,
                                        gender: r.female ? "female" : "male",
                                        generation: 0,
                                        is_deceased: true,
                                      }
                                    }
                                  />
                                  <span
                                    style={r.text > 144 ? {
                                      transform: `scaleX(${144 / r.text})`,
                                    } : undefined}
                                  >
                                    {r.card.lines.join("\n")}
                                  </span>
                                </>
                              ) : (
                                r.name
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {n.tag && (
                        <button
                          className={s.tag}
                          aria-expanded={!!n.groups.length}
                          onFocus={(e) => {
                            if (e.currentTarget.matches(":focus-visible"))
                              camera.current?.center(n);
                          }}
                          onClick={() => toggle(n)}
                        >
                          {n.tag}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <aside ref={region} hidden className={s.region} aria-hidden />
              <div ref={marks} className={s.labels} aria-hidden>
                {tree.labels.map((l) => (
                  <aside key={l.d}>Đời {l.d}</aside>
                ))}
              </div>
              <button
                ref={map}
                hidden
                className={s.map}
                aria-label="Bản đồ nhỏ"
                type="button"
              >
                <canvas width={460} height={200} />
                <i>
                  <span />
                </i>
              </button>
            </>
          ) : null}
        </div>
        {canEdit && !scope && roots.length > 1 && (
          <CuTo
            dialog={dialog}
            founders={founders}
            heads={dauChi(roots.map((g) => g.people[0]))}
          />
        )}
        {unlinked > 0 && (
          <button
            className={s.notice}
            onClick={() => {
              const url = new URL(location.href);
              for (const key of ["chi", "hien", "id", "rootId", "mo"])
                url.searchParams.delete(key);
              url.searchParams.set("doi", "0");
              url.searchParams.set("view", "list");
              history.pushState(null, "", url);
            }}
          >
            {unlinked} người chưa nối quan hệ
          </button>
        )}
      </div>

      <ViewToggle
        canEdit={canEdit}
        save={tree ? save : undefined}
        busy={busy}
      />
      {hop}
    </>
  );
}
