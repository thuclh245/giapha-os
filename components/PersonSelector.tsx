"use client";

import { Person } from "@/types";
import { getLineageBranch } from "@/utils/lineage";
import { Check, ChevronDown } from "lucide-react";
import { useId, useEffect, useRef, useState } from "react";
import ChanDung from "./chung/ChanDung";

function display(person: Person) {
  return (
    person.full_name + (person.birth_year ? ` (${person.birth_year})` : "")
  );
}
export default function PersonSelector({
  persons,
  selectedId,
  onSelect,
  placeholder = "Chọn người...",
  label = "Gốc hiển thị",
  className = "w-full sm:w-72",
  showAllOption = false,
  allOptionLabel = "Toàn bộ dữ liệu",
}: {
  persons: Person[];
  selectedId?: string | null;
  onSelect: (id: string | null) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  showAllOption?: boolean;
  allOptionLabel?: string;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentPerson = persons.find((p) => p.id === selectedId);

  const filteredPersons = persons
    .filter((p) => {
      const searchStr = `${p.full_name} ${p.birth_year || ""}`.toLowerCase();
      return searchStr.includes(searchTerm.toLowerCase());
    })
    .slice(0, 20);

  const handleSelect = (personId: string | null) => {
    dropdownRef.current?.querySelector("button")?.focus();
    onSelect(personId);
    setIsOpen(false);
    setSearchTerm("");
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const row =
    "flex min-h-12 w-full items-center gap-2 rounded-xl p-2 text-left hover:bg-(--lua-nen) aria-pressed:bg-(--lua-nen)";
  return (
    <div
      ref={dropdownRef}
      className={`relative min-w-0 max-w-full text-base wrap-anywhere ${className}`}
      onKeyDown={(e) => {
        if (isOpen && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen(false);
          dropdownRef.current?.querySelector("button")?.focus();
        }
      }}
    >
      <button
        type="button"
        className="o-nhap flex items-center gap-2 bg-(--lua-the) text-left"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {currentPerson && (
          <ChanDung person={currentPerson} className="[--co:3rem]" />
        )}
        <span className="min-w-0 flex-1">
          {label && <span className="block text-(--son)">{label}</span>}
          <strong>
            {currentPerson
              ? display(currentPerson)
              : showAllOption && !selectedId
                ? allOptionLabel
                : placeholder}
          </strong>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0" />
      </button>
      {isOpen && (
        <div className="absolute inset-x-0 z-50 mt-2 rounded-2xl border border-(--lua-vien) bg-(--lua-the) p-2 shadow-(--shadow-hover)">
          <label htmlFor={id} className="sr-only">
            Tìm theo tên hoặc năm sinh
          </label>
          <input
            id={id}
            className="o-nhap"
            placeholder="Tên hoặc năm sinh"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            autoFocus
          />
          <div className="mt-2 max-h-64 overflow-y-auto p-1">
            {showAllOption && !searchTerm && (
              <button
                type="button"
                className={row}
                aria-pressed={selectedId === null}
                onClick={() => handleSelect(null)}
              >
                {allOptionLabel}
                {selectedId === null && <Check aria-hidden />}
              </button>
            )}
            {filteredPersons.map((person) => {
              const branch = getLineageBranch(person);
              const meta = [
                branch != null ? `Chi ${branch}` : null,
                person.generation != null ? `Đời ${person.generation}` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <button
                  type="button"
                  className={row}
                  key={person.id}
                  aria-pressed={person.id === selectedId}
                  onClick={() => handleSelect(person.id)}
                >
                  <ChanDung person={person} className="[--co:3rem]" />
                  <span className="min-w-0 flex-1">
                    {display(person)}
                    {meta && (
                      <span className="block text-secondary">{meta}</span>
                    )}
                  </span>
                  {person.id === selectedId && (
                    <Check className="size-5 shrink-0" aria-hidden />
                  )}
                </button>
              );
            })}
            {!filteredPersons.length && (
              <p className="p-2">Không tìm thấy người phù hợp.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
