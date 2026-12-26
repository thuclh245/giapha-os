"use client";

import { tinhTrang } from "@/utils/deceased";
import { Person, Relationship } from "@/types";
import { lunar } from "./pha-he/dates";
import { getZodiacSign } from "@/utils/dateHelpers";
import { motion, useReducedMotion } from "framer-motion";
import { Network, Moon, Star, Users } from "lucide-react";
import Link from "next/link";
import Portrait from "./chung/ChanDung";
import { useState, useMemo } from "react";

interface FamilyStatsProps {
  year: number;
  persons: Person[];
  relationships: Relationship[];
}

// Generation breakdown row
function GenerationRow({
  gen,
  count,
  max,
  delay,
}: {
  gen: number;
  count: number;
  max: number;
  delay: number;
}) {
  const pct = max > 0 ? (count / max) * 100 : 0;
  const reduced = useReducedMotion();
  return (
    <div className="flex items-center gap-3">
      <span className="text-base font-bold text-secondary w-20 shrink-0">
        Đời {gen}
      </span>
      <div className="flex-1 h-2 bg-(--giay-lich) rounded-full overflow-hidden">
        <motion.div
          initial={reduced ? false : { width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.6, delay, ease: "easeOut" }
          }
          className="h-full bg-tertiary rounded-full"
        />
      </div>
      <span className="text-base font-bold text-primary w-8 text-right shrink-0">
        {count}
      </span>
    </div>
  );
}

export default function FamilyStats({
  year,
  persons,
  relationships,
}: FamilyStatsProps) {
  const [tab, setTab] = useState("Tổng quan");
  const stats = useMemo(() => {
    const total = persons.length;

    // Gender
    const male = persons.filter((p) => p.gender === "male").length;
    const female = persons.filter((p) => p.gender === "female").length;

    // In-laws
    const daughtersInLaw = persons.filter(
      (p) => p.is_in_law && p.gender === "female",
    ).length;
    const sonsInLaw = persons.filter(
      (p) => p.is_in_law && p.gender === "male",
    ).length;

    const status = { song: 0, mat: 0, "chua-ro": 0 };
    for (const person of persons) status[tinhTrang(person, year)]++;

    // First-born (con trưởng)
    const firstBorn = persons.filter((p) => p.birth_order === 1).length;

    // Married / unmarried (based on marriage relationships)
    const marriedIds = new Set<string>();
    relationships
      .filter((r) => r.type === "marriage")
      .forEach((r) => {
        marriedIds.add(r.person_a);
        marriedIds.add(r.person_b);
      });
    const married = persons.filter((p) => marriedIds.has(p.id)).length;
    const unmarried = total - married;

    // Generation breakdown
    const genMap = new Map<number, Person[]>();
    const zodiacMap = new Map<string, number>();
    const chineseZodiacMap = new Map<string, number>();

    persons.forEach((p) => {
      // Generations
      if (p.generation != null) {
        const group = genMap.get(p.generation) ?? [];
        group.push(p);
        genMap.set(p.generation, group);
      }

      // Zodiac Signs
      const zodiac = getZodiacSign(p.birth_day, p.birth_month);
      if (zodiac) {
        zodiacMap.set(zodiac, (zodiacMap.get(zodiac) ?? 0) + 1);
      }

      // Chinese Zodiac
      const chineseZodiac =
        lunar(p.birth_year, p.birth_month, p.birth_day)
          ?.year.split(" ")
          .at(-1) ??
        (p.birth_year
          ? [
              "Thân",
              "Dậu",
              "Tuất",
              "Hợi",
              "Tý",
              "Sửu",
              "Dần",
              "Mão",
              "Thìn",
              "Tỵ",
              "Ngọ",
              "Mùi",
            ][p.birth_year % 12]
          : null);
      if (chineseZodiac) {
        chineseZodiacMap.set(
          chineseZodiac,
          (chineseZodiacMap.get(chineseZodiac) ?? 0) + 1,
        );
      }
    });

    const generationBreakdown = Array.from(genMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([gen, group]) => {
        const years = group
          .flatMap((p) => (p.birth_year == null ? [] : [p.birth_year]))
          .sort((a, b) => a - b);
        const faces = group
          .sort(
            (a, b) =>
              Number(!!b.avatar_url) - Number(!!a.avatar_url) ||
              (a.birth_year ?? Infinity) - (b.birth_year ?? Infinity) ||
              a.full_name.localeCompare(b.full_name, "vi"),
          )
          .slice(0, 4);
        return {
          gen,
          count: group.length,
          faces,
          range: years.length
            ? "Sinh " + [...new Set([years[0], years.at(-1)])].join(" – ")
            : "",
        };
      });

    const zodiacBreakdown = Array.from(zodiacMap.entries())
      .sort((a, b) => b[1] - a[1]) // Sort by count descending
      .map(([name, count]) => ({ name, count }));

    const chineseZodiacBreakdown = Array.from(chineseZodiacMap.entries())
      .sort((a, b) => b[1] - a[1]) // Sort by count descending
      .map(([name, count]) => ({ name, count }));

    return {
      total,
      male,
      female,
      daughtersInLaw,
      sonsInLaw,
      status,
      firstBorn,
      married,
      unmarried,
      generationBreakdown,
      zodiacBreakdown,
      chineseZodiacBreakdown,
    };
  }, [persons, relationships, year]);

  const other = stats.total - stats.male - stats.female;
  const cards = [
    ["Người trong họ", stats.total],
    ["Còn sống", stats.status.song],
    ["Đã mất", stats.status.mat],
    ["Nam", stats.male],
    ["Nữ", stats.female],
    ["Con dâu", stats.daughtersInLaw],
    ["Con rể", stats.sonsInLaw],
    ["Có ghi vợ hoặc chồng", stats.married],
    ["Chưa ghi vợ hoặc chồng", stats.unmarried],
    ["Con trưởng", stats.firstBorn],
  ] as const;

  const reduced = useReducedMotion();
  return (
    <div className="bg-[color-mix(in_srgb,var(--tertiary)_13%,var(--neutral))] flex flex-col gap-3 wrap-anywhere [&_svg]:stroke-[1.5] lg:h-[calc(100svh-var(--cao-dau))]">
      <div className="flex flex-wrap justify-between items-center gap-3 px-[5%] py-4 lg:min-h-[20svh] bg-(--neutral)/40 bg-blend-screen bg-[url('/giao-dien/trang-chu/doi.webp')] bg-cover bg-position-[center_54%]">
        <h1 className="text-(length:--chu-2) text-(--son)">Thống kê gia phả</h1>
        <div
          role="group"
          aria-label="Mục thống kê"
          className="flex flex-wrap rounded-2xl border border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] bg-[color-mix(in_srgb,var(--tertiary)_4%,var(--surface))] p-1 text-base sm:text-lg font-medium"
        >
          {[
            "Tổng quan",
            "Các đời",
            ...(stats.zodiacBreakdown.length ||
            stats.chineseZodiacBreakdown.length
              ? ["Khác"]
              : []),
          ].map((label) => (
            <button
              key={label}
              aria-pressed={tab === label}
              onClick={() => setTab(label)}
              className="rounded-xl px-3 py-2 sm:px-5 hover:underline aria-pressed:bg-(--son) aria-pressed:text-(--surface)"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div
        key={tab}
        className="mx-auto w-[94%] min-h-0 flex-1 overflow-auto p-2"
      >
        {!stats.total ? (
          <p className="text-center py-8">Chưa có hồ sơ nào trong gia phả.</p>
        ) : tab === "Tổng quan" ? (
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr] lg:h-full">
            <dl className="grid grid-cols-2 gap-x-4 rounded-3xl border border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] bg-[color-mix(in_srgb,var(--tertiary)_4%,var(--surface))] px-4 py-2 sm:grid-cols-3 sm:px-6 lg:overflow-auto">
              {cards
                .filter(([, value]) => value > 0)
                .map(([label, value], i) => (
                  <motion.div
                    key={label}
                    initial={reduced ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.4, delay: i * 0.06 }
                    }
                    className="flex flex-col-reverse justify-center border-b border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] py-2 text-base first:text-(--son)"
                  >
                    <dt>{label}</dt>
                    <dd className="text-3xl font-semibold">{value}</dd>
                  </motion.div>
                ))}
              {stats.status["chua-ro"] > 0 && (
                <div className="col-span-full py-2 text-base text-(--secondary)">
                  <dt className="inline">
                    Chưa ghi tình trạng còn sống hay đã mất của{" "}
                  </dt>
                  <dd className="inline">{stats.status["chua-ro"]} người.</dd>
                </div>
              )}
            </dl>

            <div className="flex flex-col gap-3 min-h-0">
              {stats.generationBreakdown.length > 0 && (
                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1 }
                  }
                  className="bg-[color-mix(in_srgb,var(--tertiary)_4%,var(--surface))] border border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] rounded-3xl px-5 py-3 lg:overflow-auto lg:flex-1"
                >
                  <h2 className="text-(length:--chu-3) font-bold text-primary mb-2 flex items-center gap-2">
                    <Network className="size-4 text-secondary" />
                    Số người mỗi đời
                  </h2>
                  <div className="space-y-1">
                    {stats.generationBreakdown.map(({ gen, count }, i) => (
                      <GenerationRow
                        key={gen}
                        gen={gen}
                        count={count}
                        max={stats.total}
                        delay={Math.min(i, 10) * 0.04}
                      />
                    ))}
                  </div>
                  <p className="text-base text-secondary mt-4 italic">
                    Chỉ tính người đã ghi rõ đời.
                  </p>
                </motion.div>
              )}

              {/* Gender ratio visual */}
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1 }
                }
                className="bg-[color-mix(in_srgb,var(--tertiary)_4%,var(--surface))] border border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] rounded-3xl px-5 py-3"
              >
                <h2 className="text-(length:--chu-3) font-bold text-primary mb-2 flex items-center gap-2">
                  <Users className="size-4 text-secondary" />
                  Tỉ lệ giới tính
                </h2>
                <div className="flex h-5 rounded-full overflow-hidden gap-px">
                  {stats.total > 0 && (
                    <>
                      <motion.div
                        initial={reduced ? false : { flex: 0 }}
                        animate={{ flex: stats.male }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { duration: 0.7, delay: 0.1 }
                        }
                        className="bg-tertiary flex items-center justify-center"
                        title={`Nam: ${stats.male}`}
                      />
                      <motion.div
                        initial={reduced ? false : { flex: 0 }}
                        animate={{ flex: stats.female }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { duration: 0.7, delay: 0.1 }
                        }
                        className="bg-(--son) flex items-center justify-center"
                        title={`Nữ: ${stats.female}`}
                      />
                      {other > 0 && (
                        <motion.div
                          initial={reduced ? false : { flex: 0 }}
                          animate={{ flex: other }}
                          transition={
                            reduced
                              ? { duration: 0 }
                              : { duration: 0.7, delay: 0.1 }
                          }
                          className="bg-(--secondary)"
                          title={`Khác: ${other}`}
                        />
                      )}
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-base">
                  <span className="flex items-center gap-2 text-secondary">
                    <span className="size-3 rounded-full bg-tertiary inline-block" />
                    Nam — {stats.male} người (
                    {stats.total > 0
                      ? Math.round((stats.male / stats.total) * 100)
                      : 0}
                    %)
                  </span>
                  <span className="flex items-center gap-2 text-secondary">
                    <span className="size-3 rounded-full bg-(--son) inline-block" />
                    Nữ — {stats.female} người (
                    {stats.total > 0
                      ? Math.round((stats.female / stats.total) * 100)
                      : 0}
                    %)
                  </span>
                  {other > 0 && (
                    <span className="flex items-center gap-2 text-secondary">
                      <span className="size-3 rounded-full bg-(--secondary)" />
                      Khác — {other} người (
                      {Math.round((other / stats.total) * 100)}%)
                    </span>
                  )}
                </div>
              </motion.div>
            </div>
          </div>
        ) : tab === "Các đời" ? (
          <section>
            <h2 className="mb-3">Các đời nối tiếp</h2>
            {!stats.generationBreakdown.length && (
              <p>Chưa có hồ sơ ghi rõ đời.</p>
            )}
            {stats.generationBreakdown.map(({ gen, count, faces, range }) => (
              <div
                key={gen}
                className="grid gap-4 border-t border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] py-4 md:grid-cols-[12rem_1fr] items-center"
              >
                <div>
                  <h3>Đời {gen}</h3>
                  <p>{count} người</p>
                  <p className="text-base text-secondary">{range}</p>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {faces.map((p) => (
                    <Link
                      key={p.id}
                      href={`/dashboard/members?view=hall&id=${p.id}&memberModalId=${p.id}`}
                      className="flex flex-col items-center gap-2 text-center font-semibold text-base hover:underline motion-safe:transition-transform motion-safe:hover:-translate-y-1"
                    >
                      <Portrait person={p} />
                      {p.full_name || "Người này"}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </section>
        ) : !stats.zodiacBreakdown.length &&
          !stats.chineseZodiacBreakdown.length ? (
          <p>Chưa đủ ngày sinh để thống kê.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Zodiac Breakdown */}
            {stats.zodiacBreakdown.length > 0 && (
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1 }
                }
                className="bg-[color-mix(in_srgb,var(--tertiary)_4%,var(--surface))] border border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] rounded-3xl p-6"
              >
                <h2 className="text-(length:--chu-3) font-bold text-primary mb-2 flex items-center gap-2">
                  <Star className="size-4 text-secondary" />
                  Cung hoàng đạo
                </h2>
                <div className="space-y-1">
                  {stats.zodiacBreakdown.map(({ name, count }, i) => {
                    const pct =
                      stats.total > 0 ? (count / stats.total) * 100 : 0;
                    return (
                      <div key={name} className="flex items-center gap-3">
                        <span className="text-base font-bold text-secondary w-24 shrink-0">
                          {name}
                        </span>
                        <div className="flex-1 h-2 bg-(--giay-lich) rounded-full overflow-hidden">
                          <motion.div
                            initial={reduced ? false : { width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={
                              reduced
                                ? { duration: 0 }
                                : {
                                    duration: 0.6,
                                    delay: 0.1 + i * 0.07,
                                    ease: "easeOut",
                                  }
                            }
                            className="h-full bg-secondary rounded-full"
                          />
                        </div>
                        <span className="text-base font-bold text-primary w-8 text-right shrink-0">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-base text-secondary mt-4 italic">
                  Tính theo ngày, tháng sinh dương lịch.
                </p>
              </motion.div>
            )}

            {/* Chinese Zodiac Breakdown */}
            {stats.chineseZodiacBreakdown.length > 0 && (
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1 }
                }
                className="bg-[color-mix(in_srgb,var(--tertiary)_4%,var(--surface))] border border-[color-mix(in_srgb,var(--tertiary)_45%,var(--border))] rounded-3xl p-6"
              >
                <h2 className="text-(length:--chu-3) font-bold text-primary mb-2 flex items-center gap-2">
                  <Moon className="size-4 text-secondary" />
                  Con giáp
                </h2>
                <div className="space-y-1">
                  {stats.chineseZodiacBreakdown.map(({ name, count }, i) => {
                    const pct =
                      stats.total > 0 ? (count / stats.total) * 100 : 0;
                    return (
                      <div key={name} className="flex items-center gap-3">
                        <span className="text-base font-bold text-secondary w-24 shrink-0">
                          {name}
                        </span>
                        <div className="flex-1 h-2 bg-(--giay-lich) rounded-full overflow-hidden">
                          <motion.div
                            initial={reduced ? false : { width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={
                              reduced
                                ? { duration: 0 }
                                : {
                                    duration: 0.6,
                                    delay: 0.1 + i * 0.07,
                                    ease: "easeOut",
                                  }
                            }
                            className="h-full bg-secondary rounded-full"
                          />
                        </div>
                        <span className="text-base font-bold text-primary w-8 text-right shrink-0">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-base text-secondary mt-4 italic">
                  Nếu thiếu ngày hoặc tháng, con giáp được ước tính theo năm
                  sinh.
                </p>
              </motion.div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
