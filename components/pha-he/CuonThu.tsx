"use client";
/* eslint-disable @next/next/no-img-element -- Các lớp ảnh lụa cần dùng đúng tệp đã giải mã cho WAAPI. */
import { startTransition, useLayoutEffect, useRef, useState, useEffectEvent } from "react";
import Link from "next/link";
import { flushSync } from "react-dom";
import { useUser } from "@/components/UserProvider";
import { useMemberListView } from "@/context/MemberListContext";
import type { Person } from "@/types";
import { base, prepare, scrollMotion } from "./chuyenDongCuonThu";
import { loadProfile, type Profile, type Source } from "./hoSo";
import ChanDung from "../chung/ChanDung";
import s from "./cuon-thu.module.css";

export default function CuonThu({
  source,
  openerRef,
  dismiss,
  done,
}: {
  source: Source;
  dismiss: () => void;
  openerRef: React.RefObject<HTMLElement | null>;
  done: (action?: Profile["initial"] | string) => void;
}) {
  const { memberModalId: id, setMemberModalId } = useMemberListView();
  const { profile, user, isAdmin, isEditor, supabase } = useUser();
  const dialog = useRef<HTMLDialogElement>(null),
    thu = useRef<HTMLDivElement>(null),
    che = useRef<HTMLDivElement>(null);
  const motion = useRef<ReturnType<typeof scrollMotion> | null>(null);
  const [page, setPage] = useState<Profile | null>();
  const [action, act] = useState<"edit" | "tree" | null>(null);
  const finish = useEffectEvent((next: "edit" | "tree" | null) =>
    done(
      next === "edit"
        ? page?.initial
        : next === "tree"
          ? page?.href
          : undefined,
    ),
  );
  const read = useEffectEvent((key: string, signal: AbortSignal) =>
    loadProfile(
      key,
      source,
      supabase,
      isAdmin,
      isEditor,
      signal,
      !profile?.is_active,
    ),
  );
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (!openerRef.current && document.activeElement instanceof HTMLElement)
      openerRef.current = document.activeElement;
    el.showModal();
    motion.current = scrollMotion(thu.current!);
    return () => {
      motion.current?.dispose();
      el.close();
    };
  }, [openerRef]);
  const target = page?.p.id === id ? action : null;
  useLayoutEffect(() => {
    const roll = motion.current!,
      paper = thu.current!,
      shade = che.current!;
    const controller = new AbortController(),
      { signal } = controller;
    async function update() {
      const change = paper.classList.contains(s.hien);
      if (!id || target) {
        shade.classList.remove(s.mo);
        await roll.close(false);
        if (signal.aborted) return;
        paper.classList.remove(s.hien);
        await roll.wait(260);
        // Đóng cùng lượt đổi URL để mã hồ sơ cũ không mở lại cuốn thư.
        if (!signal.aborted) startTransition(() => finish(target));
        return;
      }
      shade.classList.add(s.mo);
      const data = read(id, signal).catch(() => null);
      const images = prepare();
      if (change) {
        await roll.close(true);
        if (signal.aborted) return;
        flushSync(() => setPage(undefined));
      }
      await images;
      if (signal.aborted) return;
      // Không thay nội dung trong lúc lụa cũ còn nhìn thấy.
      const ready = data.then((next) => {
        if (signal.aborted) return;
        flushSync(() => {
          setPage(next);
          act(null);
        });
      });
      if (!change) {
        await Promise.resolve();
        if (signal.aborted) return;
        paper.getBoundingClientRect();
        paper.classList.add(s.hien);
        await roll.wait(260);
      }
      await ready;
      if (signal.aborted) return;
      roll.open(change);
      paper
        .querySelector<HTMLButtonElement>("button[aria-label]")
        ?.focus({ preventScroll: true });
    }
    void update();
    return () => controller.abort();
  }, [id, target, isAdmin, isEditor, profile?.is_active]);
  function close() {
    act(null);
    dismiss();
  }
  const m = page?.mat ? "-mat" : "";
  function group(title: string, list: Person[]) {
    if (!list.length) return null;
    return (
      <div className={s.nhom}>
        <img src={base + "ngan-2.webp"} alt="" />
        <span>{title}</span>
        <div className={s.ds}>
          {list.map((q) => (
            <button
              key={q.id}
              className={q.gender === "female" ? s.f : undefined}
              onClick={() => {
                act(null);
                setMemberModalId(q.id);
              }}
            >
              {q.full_name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={page?.p.full_name ?? "Hồ sơ gia phả"}
      className={s.dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current || e.target === che.current) close();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>("button:enabled, a[href]"),
        );
        const i = buttons.findIndex((b) => b === document.activeElement);
        if (i < 0 || (e.shiftKey ? i === 0 : i === buttons.length - 1)) {
          e.preventDefault();
          (e.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
        }
      }}
    >
      <div ref={che} className={s.che} />
      <div ref={thu} className={s.thu}>
        <div className={s.bong} />
        <div className={s.k + " " + s.k1}>
          <div className={s.k} data-k2>
            <div
              data-k3
              className={[
                s.k,
                s.lua,
                page?.mat ? s.mat : "",
                page?.p.gender === "female" ? s.nu : "",
                page && page.children.length > 6 ? s.dong8 : "",
              ].join(" ")}
            >
              <div key={page?.p.id} className={s.chu}>
                {page ? (
                  <>
                    <div className={s.dau}>
                      <h1
                        style={{
                          backgroundImage:
                            "url(" + base + "dau-ten" + m + ".webp)",
                        }}
                      >
                        <span>{page.p.full_name}</span>
                      </h1>
                      {page.meta && <small>{page.meta}</small>}
                    </div>
                    <div className={s.giua}>
                      <div className={s.tin}>
                        <ChanDung person={page.p} className={s.avatar} />
                        {isEditor && (
                          <button className={s.doi} onClick={() => act("edit")}>
                            Đổi ảnh
                          </button>
                        )}
                        <dl>
                          {page.rows.map(([name, value]) => (
                            <div key={name}>
                              <dt>{name}</dt>
                              <dd>{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                      <img
                        className={s.vach}
                        src={base + "vach-doc.webp"}
                        alt=""
                      />
                      <div className={s.nha}>
                        {group("Cha mẹ", page.parents)}
                        {group(
                          page.p.gender === "female"
                            ? "Chồng"
                            : page.p.gender === "male"
                              ? "Vợ"
                              : "Vợ/Chồng",
                          page.partners,
                        )}
                        {group("Các con", page.children)}
                      </div>
                    </div>
                    <div className={s.chan}>
                      {!user ? (
                        <Link
                          className={s.edit}
                          href={
                            "/login?tiep=" +
                            encodeURIComponent(
                              "/dashboard/members?view=hall&id=" +
                                page.p.id +
                                "&memberModalId=" +
                                page.p.id,
                            )
                          }
                        >
                          Đăng nhập
                        </Link>
                      ) : (
                        !isEditor &&
                        profile?.is_active &&
                        profile?.person_id === page.p.id && (
                          <Link className={s.edit} href="/dashboard/toi">
                            Sửa
                          </Link>
                        )
                      )}
                      <button className={s.nut} onClick={() => act("tree")}>
                        Xem trên cây
                      </button>
                      {isEditor && (
                        <button className={s.edit} onClick={() => act("edit")}>
                          Sửa
                        </button>
                      )}
                    </div>
                  </>
                ) : page === null ? (
                  <p role="alert" className={s.error}>
                    Không thể tải thông tin thành viên.
                  </p>
                ) : null}
                <button className={s.dongnut} aria-label="Đóng" onClick={close}>
                  ×
                </button>
              </div>
            </div>
          </div>
        </div>
        {(["a", "b"] as const).map((c) => (
          <div key={c} className={s.ong + " " + s[c]}>
            <img className={s.nep} src={base + "nep.webp"} alt="" />
            <div className={s.guong}>
              <img className={s.go} src={base + "truc" + m + ".webp"} alt="" />
              <div
                className={s.cuon}
                style={{
                  backgroundImage: "url(" + base + "lua" + m + ".webp)",
                }}
              >
                <i
                  style={{
                    backgroundImage: "url(" + base + "lua" + m + ".webp)",
                  }}
                />
                <img src={base + "cuon-bong.webp"} alt="" />
              </div>
            </div>
          </div>
        ))}
        {(["a", "b"] as const).map((c) => (
          <div key={c} className={s.tua + " " + s[c]}>
            {[2, 3, 1].map((i) => (
              <img
                key={i}
                className={i === 1 ? undefined : s.soi}
                src={base + "tua-" + i + ".webp"}
                alt=""
              />
            ))}
          </div>
        ))}
      </div>
    </dialog>
  );
}
