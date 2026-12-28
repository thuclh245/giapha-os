"use client";

import { tinhTrang } from "@/utils/deceased";
import { Person } from "@/types";
import { lunar } from "./pha-he/dates";
import { getZodiacSign } from "@/utils/dateHelpers";
import { motion, useReducedMotion } from "framer-motion";
import { Network, Moon, Star, Users } from "lucide-react";
import { useMemberListView } from "@/context/MemberListContext";
import Portrait from "./chung/ChanDung";
import { useState, useMemo } from "react";

interface FamilyStatsProps {
  year: number;
  persons: Person[];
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
      <div className="flex-1 h-2 bg-(--lua-nen) rounded-full overflow-hidden">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          style={{ width: `${pct}%`, transformOrigin: "left" }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.6, delay, ease: "easeOut" }
          }
          className="h-full bg-(--son) rounded-full"
        />
      </div>
      <span className="text-base font-bold text-primary w-8 text-right shrink-0">
        {count}
      </span>
    </div>
  );
}

export default function FamilyStats({ year, persons }: FamilyStatsProps) {
  const { setMemberModalId } = useMemberListView();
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
      generationBreakdown,
      zodiacBreakdown,
      chineseZodiacBreakdown,
    };
  }, [persons, year]);

  const other = stats.total - stats.male - stats.female;
  const counts = [
    ["Còn sống", stats.status.song],
    ["Đã mất", stats.status.mat],
    ["Chưa rõ tình trạng", stats.status["chua-ro"]],
    ["Con dâu", stats.daughtersInLaw],
    ["Con rể", stats.sonsInLaw],
  ] as const;
  const genders = [
    ["Nam", stats.male, "bg-(--son)"],
    ["Nữ", stats.female, "bg-(--lua-vien)"],
    ["Khác", other, "bg-(--secondary)"],
  ] as const;

  const reduced = useReducedMotion();
  return (
    <div className="bg-(--lua-nen) flex flex-col gap-3 wrap-anywhere [&_svg]:stroke-[1.5] lg:h-[calc(100svh-var(--cao-dau))]">
      <div className="flex flex-wrap justify-between items-center gap-3 px-[5%] py-4 lg:min-h-[20svh] bg-(--lua-the)/40 bg-blend-screen bg-[url('/giao-dien/trang-chu/doi.webp')] bg-cover bg-position-[center_54%]">
        <h1 className="text-(length:--chu-2) text-(--son)">Thống kê gia phả</h1>
        <div
          role="group"
          aria-label="Mục thống kê"
          className="flex flex-wrap rounded-2xl border border-(--lua-vien) bg-(--lua-the) p-1 text-base sm:text-lg font-medium"
        >
          {[
            "Tổng quan",
            ...(stats.generationBreakdown.length ? ["Các đời"] : []),
            ...(stats.zodiacBreakdown.length ||
            stats.chineseZodiacBreakdown.length
              ? ["Ngày sinh"]
              : []),
          ].map((label) => (
            <button
              key={label}
              aria-pressed={tab === label}
              onClick={() => setTab(label)}
              className="min-h-12 rounded-xl px-2 py-2 sm:px-5 hover:underline aria-pressed:bg-(--son) aria-pressed:text-(--lua-the)"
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
        {!stats.total ? null : tab === "Tổng quan" ? (
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr] lg:h-full">
            <div className="the-lua flex flex-col justify-center-safe gap-4 lg:overflow-auto">
              <p className="font-serif font-bold text-(--son) text-3xl lining-nums proportional-nums text-center">
                <span className="block text-7xl sm:text-8xl mb-2">
                  {stats.total}
                </span>
                con cháu
              </p>
              <dl>
                {counts.map(
                  ([label, value]) =>
                    value > 0 && (
                      <div
                        key={label}
                        className="flex items-baseline justify-between gap-3 border-t border-(--lua-vien) py-2"
                      >
                        <dt>{label}</dt>
                        <dd className="font-serif text-2xl font-bold lining-nums proportional-nums">
                          {value}
                        </dd>
                      </div>
                    ),
                )}
              </dl>
            </div>

            <div className="flex flex-col gap-3 min-h-0">
              {stats.generationBreakdown.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1 }
                  }
                  className="the-lua px-5 py-3 lg:overflow-auto lg:flex-1"
                >
                  <h2 className="tieu-muc mb-2 flex items-center gap-2">
                    <Network className="size-5" />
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
                </motion.div>
              )}

              {/* Gender ratio visual */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1 }
                }
                className="the-lua px-5 py-3"
              >
                <h2 className="tieu-muc mb-2 flex items-center gap-2">
                  <Users className="size-5" />
                  Tỉ lệ giới tính
                </h2>
                <div className="flex h-5 rounded-full overflow-hidden">
                  {genders.map(
                    ([label, count, color]) =>
                      count > 0 && (
                        <div
                          key={label}
                          style={{ flex: count }}
                          className={color}
                        />
                      ),
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-base">
                  {genders.map(
                    ([label, count, color]) =>
                      count > 0 && (
                        <span key={label} className="flex items-center gap-2">
                          <span className={`size-3 rounded-full ${color}`} />
                          {label} {count} (
                          {Math.round((count / stats.total) * 100)}%)
                        </span>
                      ),
                  )}
                </div>
              </motion.div>
            </div>
          </div>
        ) : tab === "Các đời" ? (
          <section>
            {stats.generationBreakdown.map(({ gen, count, faces, range }) => (
              <div
                key={gen}
                className="grid gap-4 border-t border-(--lua-vien) py-4 md:grid-cols-[12rem_1fr] items-center"
              >
                <div>
                  <h3 className="text-(--son)">Đời {gen}</h3>
                  <p>{count} người</p>
                  <p className="text-base text-secondary">{range}</p>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {faces.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setMemberModalId(p.id)}
                      className="flex flex-col items-center gap-2 text-center font-serif font-bold text-(--son) underline underline-offset-4 motion-safe:transition-transform motion-safe:hover:-translate-y-1"
                    >
                      <Portrait person={p} />
                      {p.full_name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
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
                className="the-lua p-6"
              >
                <h2 className="tieu-muc mb-2 flex items-center gap-2">
                  <Star className="size-5" />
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
                        <div className="flex-1 h-2 bg-(--lua-nen) rounded-full overflow-hidden">
                          <motion.div
                            initial={reduced ? false : { scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            style={{
                              width: `${pct}%`,
                              transformOrigin: "left",
                            }}
                            transition={
                              reduced
                                ? { duration: 0 }
                                : {
                                    duration: 0.6,
                                    delay: 0.1 + i * 0.07,
                                    ease: "easeOut",
                                  }
                            }
                            className="h-full bg-(--son) rounded-full"
                          />
                        </div>
                        <span className="text-base font-bold text-primary w-8 text-right shrink-0">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-base text-secondary mt-4">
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
                className="the-lua p-6"
              >
                <h2 className="tieu-muc mb-2 flex items-center gap-2">
                  <Moon className="size-5" />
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
                        <div className="flex-1 h-2 bg-(--lua-nen) rounded-full overflow-hidden">
                          <motion.div
                            initial={reduced ? false : { scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            style={{
                              width: `${pct}%`,
                              transformOrigin: "left",
                            }}
                            transition={
                              reduced
                                ? { duration: 0 }
                                : {
                                    duration: 0.6,
                                    delay: 0.1 + i * 0.07,
                                    ease: "easeOut",
                                  }
                            }
                            className="h-full bg-(--son) rounded-full"
                          />
                        </div>
                        <span className="text-base font-bold text-primary w-8 text-right shrink-0">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-base text-secondary mt-4">
                  Thiếu ngày hoặc tháng thì tạm tính theo năm sinh.
                </p>
              </motion.div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
