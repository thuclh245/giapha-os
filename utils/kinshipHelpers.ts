export interface KinshipResult {
  /** Person A gọi Person B là gì */
  aCallsB: string;
  /** Person B gọi Person A là gì */
  bCallsA: string;
  /** Mô tả chi tiết nhánh quan hệ */
  description: string;
  /** Số bậc cách nhau */
  distance: number;
  /** Các bước quan hệ chi tiết */
  pathLabels: string[];
  /** Mỗi nhánh đi từ con của tổ chung xuống người được chọn. */
  chart?: { roots: string[]; left: string[]; right: string[] };
  route?: { id: string; relation: string }[];
}

export interface PersonNode {
  id: string;
  full_name: string;
  gender: "male" | "female" | "other";
  birth_year: number | null;
  birth_order: number | null;
  generation: number | null;
  is_in_law: boolean;
  note?: string | null;
}

interface RelEdge {
  type: "marriage" | "biological_child" | "adopted_child" | string;
  person_a: string;
  person_b: string;
}

const COMMON_FOUNDER_ID = "__common_lineage_founder__";
const COMMON_FOUNDRESS_ID = "__common_lineage_foundress__";

// ── Helpers ──────────────────────────────────────────────────────────

/**
 * So sánh thứ bậc giữa hai người (cùng bố mẹ hoặc cùng thế hệ)
 * Ưu tiên: Thứ tự sinh (birth_order) -> Năm sinh (birth_year)
 */
function compareSeniority(
  a: PersonNode,
  b: PersonNode,
): "senior" | "junior" | "equal" {
  if (a.id === b.id) return "equal";

  if (a.birth_order && b.birth_order) {
    if (a.birth_order < b.birth_order) return "senior";
    if (a.birth_order > b.birth_order) return "junior";
  }

  if (a.birth_year && b.birth_year) {
    if (a.birth_year < b.birth_year) return "senior";
    if (a.birth_year > b.birth_year) return "junior";
  }

  return "equal";
}

function getLineageHeadBranch(person: PersonNode): number | null {
  const match = person.note?.match(/Người đứng đầu\s*Chi\s*(?:[:#]\s*)?(\d+)/i);
  return match ? Number(match[1]) : null;
}

function getFounderTerm(
  person: PersonNode,
  spouseMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
): string | null {
  if (getLineageHeadBranch(person) != null) {
    return person.gender === "female" ? "Bà tổ" : "Ông tổ";
  }

  const hasHeadSpouse = (spouseMap.get(person.id) ?? []).some((spouseId) => {
    const spouse = personsMap.get(spouseId);
    return spouse ? getLineageHeadBranch(spouse) != null : false;
  });

  if (!hasHeadSpouse) return null;
  return person.gender === "female" ? "Bà tổ" : "Ông tổ";
}

function getAncestorDepth(
  descendantId: string,
  ancestorId: string,
  parentMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
): number | null {
  const ancestry = getAncestryData(descendantId, parentMap, personsMap);
  const match = ancestry.get(ancestorId);
  if (!match || match.depth === 0) return null;
  return match.depth;
}

function isAncestorOrFounderSpouse(
  descendantId: string,
  ancestorId: string,
  parentMap: Map<string, string[]>,
  spouseMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
): boolean {
  // Con ruột vẫn gọi Bố, Mẹ. Từ đời cháu mới gọi theo quy ước đầu Chi.
  const depth = getAncestorDepth(descendantId, ancestorId, parentMap, personsMap);
  if (depth != null) return depth > 1;

  return (spouseMap.get(ancestorId) ?? []).some((spouseId) => {
    const spouse = personsMap.get(spouseId);
    return (
      spouse != null &&
      getLineageHeadBranch(spouse) != null &&
      (getAncestorDepth(descendantId, spouseId, parentMap, personsMap) ?? 0) > 1
    );
  });
}

function applyFounderTerms(
  result: KinshipResult,
  personA: PersonNode,
  personB: PersonNode,
  parentMap: Map<string, string[]>,
  spouseMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
): KinshipResult {
  const founderTermA = getFounderTerm(personA, spouseMap, personsMap);
  const founderTermB = getFounderTerm(personB, spouseMap, personsMap);
  let aCallsB = result.aCallsB;
  let bCallsA = result.bCallsA;
  const pathLabels = [...result.pathLabels];

  if (
    founderTermB &&
    isAncestorOrFounderSpouse(
      personA.id,
      personB.id,
      parentMap,
      spouseMap,
      personsMap,
    )
  ) {
    aCallsB = founderTermB;
    pathLabels.push(`${personB.full_name} là ${founderTermB} của Chi.`);
  }

  if (
    founderTermA &&
    isAncestorOrFounderSpouse(
      personB.id,
      personA.id,
      parentMap,
      spouseMap,
      personsMap,
    )
  ) {
    bCallsA = founderTermA;
    pathLabels.push(`${personA.full_name} là ${founderTermA} của Chi.`);
  }

  if (aCallsB === result.aCallsB && bCallsA === result.bCallsA) {
    return result;
  }

  return {
    ...result,
    aCallsB,
    bCallsA,
    description: `${result.description} - Quy ước đầu Chi`,
    pathLabels,
  };
}

function getSpouseRole(person: PersonNode): string {
  return person.gender === "male" ? "Chồng" : "Vợ";
}

function addCommonLineageFounders(
  personsMap: Map<string, PersonNode>,
  parentMap: Map<string, string[]>,
  spouseMap: Map<string, string[]>,
) {
  const explicitLineageHeads = [...personsMap.values()].filter(
    (person) => getLineageHeadBranch(person) != null,
  );
  const lineageHeads =
    explicitLineageHeads.length > 0
      ? explicitLineageHeads
      : [...personsMap.values()].filter(
          (person) => person.generation === 1 && !person.is_in_law,
        );

  if (lineageHeads.length < 2) return;

  personsMap.set(COMMON_FOUNDER_ID, {
    id: COMMON_FOUNDER_ID,
    full_name: "Ông/Bà tổ chung dòng họ",
    gender: "male",
    birth_year: null,
    birth_order: null,
    generation: 0,
    is_in_law: false,
    note: "Tổ tiên chung ảo dùng để nối các Chi khi dữ liệu không ghi rõ đời trên.",
  });
  personsMap.set(COMMON_FOUNDRESS_ID, {
    id: COMMON_FOUNDRESS_ID,
    full_name: "Bà tổ chung dòng họ",
    gender: "female",
    birth_year: null,
    birth_order: null,
    generation: 0,
    is_in_law: false,
    note: "Tổ tiên chung ảo dùng để nối các Chi khi dữ liệu không ghi rõ đời trên.",
  });
  spouseMap.set(COMMON_FOUNDER_ID, [COMMON_FOUNDRESS_ID]);
  spouseMap.set(COMMON_FOUNDRESS_ID, [COMMON_FOUNDER_ID]);

  for (const head of lineageHeads) {
    const parents = parentMap.get(head.id) ?? [];
    if (!parents.includes(COMMON_FOUNDER_ID)) {
      parents.push(COMMON_FOUNDER_ID);
    }
    if (!parents.includes(COMMON_FOUNDRESS_ID)) {
      parents.push(COMMON_FOUNDRESS_ID);
    }
    parentMap.set(head.id, parents);
  }
}

function resolveCoSpouseKinship(
  personA: PersonNode,
  personB: PersonNode,
  spouseMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
  personIndex: Map<string, number>,
): KinshipResult | null {
  const sharedSpouseId = (spouseMap.get(personA.id) ?? []).find((spouseId) =>
    (spouseMap.get(personB.id) ?? []).includes(spouseId),
  );
  if (!sharedSpouseId) return null;

  const sharedSpouse = personsMap.get(sharedSpouseId);
  if (!sharedSpouse) return null;

  const spousesOfSharedPerson = spouseMap.get(sharedSpouseId) ?? [];
  const orderA = spousesOfSharedPerson.indexOf(personA.id);
  const orderB = spousesOfSharedPerson.indexOf(personB.id);
  const seniority = compareSeniority(personA, personB);
  const isASenior =
    orderA !== -1 && orderB !== -1 && orderA !== orderB
      ? orderA < orderB
      : seniority === "senior" ||
        (seniority === "equal" &&
          (personIndex.get(personA.id) ?? Infinity) <
            (personIndex.get(personB.id) ?? Infinity));

  return {
    aCallsB: isASenior ? "Em" : personB.gender === "male" ? "Anh" : "Chị",
    bCallsA: !isASenior ? "Em" : personA.gender === "male" ? "Anh" : "Chị",
    chart: {
      roots: [personA.id, sharedSpouseId, personB.id],
      left: [],
      right: [],
    },
    description: `Quan hệ đồng phối ngẫu của ${sharedSpouse.full_name}`,
    distance: 0,
    pathLabels: [
      `${personA.full_name} là ${getSpouseRole(personA).toLowerCase()} của ${sharedSpouse.full_name}.`,
      `${personB.full_name} là ${getSpouseRole(personB).toLowerCase()} của ${sharedSpouse.full_name}.`,
    ],
  };
}

function resolveCoupleParentKinship(
  personA: PersonNode,
  personB: PersonNode,
  parentMap: Map<string, string[]>,
  spouseMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
): KinshipResult | null {
  const parentsOfA = parentMap.get(personA.id) ?? [];
  const parentsOfB = parentMap.get(personB.id) ?? [];

  const parentOfA = parentsOfA.find((parentId) =>
    (spouseMap.get(personB.id) ?? []).includes(parentId),
  );
  if (parentOfA) {
    const parent = personsMap.get(parentOfA);
    return {
      aCallsB: personB.gender === "female" ? "Mẹ" : "Bố",
      bCallsA: "Con",
      description: "Quan hệ con của cặp vợ chồng",
      distance: 1,
      chart: { roots: [parentOfA, personB.id], left: [personA.id], right: [] },
      pathLabels: parent
        ? [
            `${personA.full_name} là con của ${parent.full_name}.`,
            `${personB.full_name} là ${getSpouseRole(personB).toLowerCase()} của ${parent.full_name}.`,
          ]
        : [],
    };
  }

  const parentOfB = parentsOfB.find((parentId) =>
    (spouseMap.get(personA.id) ?? []).includes(parentId),
  );
  if (parentOfB) {
    const parent = personsMap.get(parentOfB);
    return {
      aCallsB: "Con",
      bCallsA: personA.gender === "female" ? "Mẹ" : "Bố",
      description: "Quan hệ con của cặp vợ chồng",
      distance: 1,
      chart: { roots: [parentOfB, personA.id], left: [], right: [personB.id] },
      pathLabels: parent
        ? [
            `${personB.full_name} là con của ${parent.full_name}.`,
            `${personA.full_name} là ${getSpouseRole(personA).toLowerCase()} của ${parent.full_name}.`,
          ]
        : [],
    };
  }

  return null;
}

// ── Vietnamese Terminology Constants ──────────────────────────────────────

const ANCESTORS = [
  "",
  "Bố/Mẹ",
  "Ông/Bà",
  "Cụ",
  "Kỵ",
  "Sơ",
  "Tiệm",
  "Tiểu",
  "Di",
  "Diễn",
];
const DESCENDANTS = [
  "",
  "Con",
  "Cháu",
  "Chắt",
  "Chút",
  "Chít",
  "Chét",
  "Chót",
  "Chẹt",
];

/**
 * Lấy danh xưng trực hệ vế trên
 */
function getDirectAncestorTerm(
  depth: number,
  gender: "male" | "female" | "other",
  isPaternal: boolean,
): string {
  if (depth === 1) return gender === "female" ? "Mẹ" : "Bố";
  if (depth === 2) {
    const base = gender === "female" ? "Bà" : "Ông";
    return `${base} ${isPaternal ? "nội" : "ngoại"}`;
  }
  const title = ANCESTORS[depth] || `Tổ đời ${depth}`;
  if (depth === 3) {
    const base = gender === "female" ? "Cụ bà (bà cố)" : "Cụ ông (ông cố)";
    return `${base} ${isPaternal ? "nội" : "ngoại"}`;
  }
  return title;
}

/**
 * Lấy danh xưng trực hệ vế dưới
 */
function getDirectDescendantTerm(depth: number): string {
  const base = DESCENDANTS[depth] || `Cháu đời ${depth}`;
  return base;
}

// ── Core Algorithm ──────────────────────────────────────────────────────────

// So thứ bậc ở hai nhánh huyết thống. Khi gọi dâu/rể, dùng giới tính
// của người được chọn nhưng giữ nguyên vai của vợ/chồng họ.
function resolveBloodTerms(
  pathA: PersonNode[],
  pathB: PersonNode[],
  personA: PersonNode,
  personB: PersonNode,
  marriedA: boolean,
  marriedB: boolean,
): [string, string, string] {
  const depthA = pathA.length;
  const depthB = pathB.length;
  if (depthA < depthB) {
    const [bCallsA, aCallsB, desc] = resolveBloodTerms(
      pathB,
      pathA,
      personB,
      personA,
      marriedB,
      marriedA,
    );
    return [aCallsB, bCallsA, desc];
  }

  const suffixA = personA.gender === "male" ? " rể" : " dâu";
  const familyA = personA.gender === "male" ? " vợ" : " chồng";
  if (depthB === 0) {
    const paternal = pathA[1]?.gender === "male";
    return [
      getDirectAncestorTerm(depthA, personB.gender, paternal) +
        (marriedA ? familyA : ""),
      getDirectDescendantTerm(depthA) + (marriedA ? suffixA : ""),
      "Quan hệ Trực hệ",
    ];
  }

  const branchA = pathA[depthA - 1];
  const branchB = pathB[depthB - 1];
  const seniority = compareSeniority(branchA, branchB);
  const paternal = (depthB === 1 ? branchA : pathA[1]).gender === "male";
  const side = paternal ? "Nội" : "Ngoại";
  const cousin = depthB > 1;

  if (depthA === depthB) {
    function sibling(
      target: PersonNode,
      older: boolean,
      married: boolean,
      caller: PersonNode,
      throughSpouse: boolean,
    ) {
      const male = target.gender === "male";
      const senior = male ? "Anh" : "Chị";
      const role =
        seniority === "equal" ? senior + "/Em" : older ? senior : "Em";
      const family = caller.gender === "male" ? " vợ" : " chồng";
      if (married || throughSpouse)
        return role + (married ? (male ? " rể" : " dâu") : family) +
          (cousin ? " (họ)" : "");
      if (cousin) return role + " họ";
      return seniority === "equal" ? role : role + (male ? " trai" : " gái");
    }
    return [
      sibling(personB, seniority === "junior", marriedB, personA, marriedA),
      sibling(personA, seniority === "senior", marriedA, personB, marriedB),
      cousin ? `Anh em họ ${side}` : "Anh chị em ruột",
    ];
  }

  // A ở đời dưới. Anh chị em họ của bố/mẹ cũng theo bên của bố/mẹ,
  // dù nhánh ngay dưới tổ chung đi qua một người khác giới.
  const gap = depthA - depthB;
  const female = personB.gender === "female";
  let term = "";
  if (gap === 1 || !cousin) {
    let younger: string;
    if (pathB[0].gender === "female")
      younger = marriedB ? "Dượng" : paternal ? "Cô" : "Dì";
    else if (paternal) younger = marriedB ? "Thím" : "Chú";
    else younger = marriedB ? "Mợ" : "Cậu";
    if (seniority === "equal") term = "Bác/" + younger;
    else term = seniority === "junior" ? "Bác" : younger;
  }
  if (gap > 1) {
    let prefix = ANCESTORS[gap] || `Tổ đời ${gap}`;
    if (gap === 2) prefix = female ? "Bà" : "Ông";
    if (gap === 3) prefix = female ? "Cụ bà" : "Cụ ông";
    term = term ? prefix + " " + term : prefix;
  }
  const relative = cousin ? " họ" : "";
  return [
    term + relative + (marriedA && !marriedB ? familyA : ""),
    getDirectDescendantTerm(Math.max(2, gap)) +
      (marriedA ? suffixA : "") + relative,
    cousin ? `Họ hàng ${side}` : `Bên ${side} (Vế trên)`,
  ];
}

// ── Data Processing ──────────────────────────────────────────────────────────

function getAncestryData(
  id: string,
  parentMap: Map<string, string[]>,
  personsMap: Map<string, PersonNode>,
) {
  const depths = new Map<string, { depth: number; path: PersonNode[] }>();
  const queue: { id: string; depth: number; path: PersonNode[] }[] = [
    { id, depth: 0, path: [] },
  ];

  while (queue.length > 0) {
    const { id: currentId, depth, path } = queue.shift()!;
    if (!depths.has(currentId)) {
      depths.set(currentId, { depth, path });

      const currentNode = personsMap.get(currentId);
      if (!currentNode) continue;

      const parents = parentMap.get(currentId) ?? [];
      for (const pId of parents) {
        const pNode = personsMap.get(pId);
        if (pNode) {
          // Lưu con đường: từ người gốc lên, path chứa các nút trung gian
          queue.push({
            id: pId,
            depth: depth + 1,
            path: [...path, currentNode],
          });
        }
      }
    }
  }
  return depths;
}

function findBloodKinship(
  personA: PersonNode,
  personB: PersonNode,
  personsMap: Map<string, PersonNode>,
  parentMap: Map<string, string[]>,
  selectedA = personA,
  selectedB = personB,
): KinshipResult | null {
  const ancA = getAncestryData(personA.id, parentMap, personsMap);
  const ancB = getAncestryData(personB.id, parentMap, personsMap);

  let lcaId: string | null = null;
  let minDistance = Infinity;

  for (const [id, dataA] of ancA) {
    if (ancB.has(id)) {
      const dist = dataA.depth + ancB.get(id)!.depth;
      if (dist < minDistance) {
        minDistance = dist;
        lcaId = id;
      }
    }
  }

  if (!lcaId) return null;

  const dataA = ancA.get(lcaId)!;
  const dataB = ancB.get(lcaId)!;

  const [aCallsB, bCallsA, description] = resolveBloodTerms(
    dataA.path,
    dataB.path,
    selectedA,
    selectedB,
    selectedA.id !== personA.id,
    selectedB.id !== personB.id,
  );

  const lcaName = personsMap.get(lcaId)?.full_name ?? "Tổ tiên chung";
  const pathParts: string[] = [];
  if (personA.id !== lcaId) {
    pathParts.push(`${personA.full_name} cách ${lcaName} ${dataA.depth} đời.`);
  }
  if (personB.id !== lcaId) {
    pathParts.push(`${personB.full_name} cách ${lcaName} ${dataB.depth} đời.`);
  }

  return {
    aCallsB,
    bCallsA,
    description: `${description} (Tổ tiên chung: ${lcaName})`,
    distance: minDistance,
    pathLabels: pathParts,
    chart: {
      roots: [COMMON_FOUNDER_ID, COMMON_FOUNDRESS_ID].includes(lcaId)
        ? []
        : [lcaId],
      left: dataA.path.map((p) => p.id).reverse(),
      right: dataB.path.map((p) => p.id).reverse(),
    },
  };
}

// ── Main Entry Point ──────────────────────────────────────────────────────────

export function computeKinship(
  personA: PersonNode,
  personB: PersonNode,
  persons: PersonNode[],
  relationships: RelEdge[],
): KinshipResult | null {
  if (personA.id === personB.id) return null;

  const personsMap = new Map(persons.map((p) => [p.id, p]));
  const personIndex = new Map(persons.map((p, index) => [p.id, index]));
  const parentMap = new Map<string, string[]>();
  const spouseMap = new Map<string, string[]>();

  for (const r of relationships) {
    if (r.type === "biological_child" || r.type === "adopted_child") {
      const p = parentMap.get(r.person_b) ?? [];
      p.push(r.person_a);
      parentMap.set(r.person_b, p);
    } else if (r.type === "marriage") {
      const sA = spouseMap.get(r.person_a) ?? [];
      sA.push(r.person_b);
      spouseMap.set(r.person_a, sA);
      const sB = spouseMap.get(r.person_b) ?? [];
      sB.push(r.person_a);
      spouseMap.set(r.person_b, sB);
    }
  }
  addCommonLineageFounders(personsMap, parentMap, spouseMap);

  // 0. Kiểm tra quan hệ hôn nhân trực tiếp
  const spousesA = spouseMap.get(personA.id) ?? [];
  if (spousesA.includes(personB.id)) {
    return {
      aCallsB: personB.gender === "female" ? "Vợ" : "Chồng",
      bCallsA: personA.gender === "female" ? "Vợ" : "Chồng",
      description: "Quan hệ Hôn nhân",
      distance: 0,
      chart: { roots: [personA.id, personB.id], left: [], right: [] },
      pathLabels: [`${personA.full_name} và ${personB.full_name} là vợ chồng.`],
    };
  }

  // 1. Kiểm tra hai người cùng là vợ/chồng của một người.
  const coSpouse = resolveCoSpouseKinship(
    personA,
    personB,
    spouseMap,
    personsMap,
    personIndex,
  );
  if (coSpouse) return coSpouse;

  // 2. Nếu một người là con của cặp vợ chồng, coi người phối ngẫu của bố/mẹ
  // là bố/mẹ trong phạm vi gia phả, không tách riêng mẹ đẻ/mẹ kế.
  const coupleParent = resolveCoupleParentKinship(
    personA,
    personB,
    parentMap,
    spouseMap,
    personsMap,
  );
  if (coupleParent) {
    return applyFounderTerms(
      coupleParent,
      personA,
      personB,
      parentMap,
      spouseMap,
      personsMap,
    );
  }

  // 3. Kiểm tra quan hệ huyết thống
  const blood = findBloodKinship(personA, personB, personsMap, parentMap);
  if (blood) {
    return applyFounderTerms(
      blood,
      personA,
      personB,
      parentMap,
      spouseMap,
      personsMap,
    );
  }

  // 4. Qua vợ/chồng của một bên trước, rồi mới đến cả hai bên.
  const spousesB = spouseMap.get(personB.id) ?? [];
  function viaMarriage(idA: string, idB: string) {
    const a = personsMap.get(idA);
    const b = personsMap.get(idB);
    if (!a || !b || idA === idB) return null;
    const res = findBloodKinship(a, b, personsMap, parentMap, personA, personB);
    if (!res) return null;
    const marriedA = idA !== personA.id;
    const marriedB = idB !== personB.id;
    const through = marriedA && marriedB
      ? `cả ${a.full_name} và ${b.full_name}`
      : marriedA ? a.full_name : b.full_name;
    if (marriedA)
      res.pathLabels.unshift(
        `${personA.full_name} là ${getSpouseRole(personA).toLowerCase()} của ${a.full_name}`,
      );
    if (marriedB)
      res.pathLabels.push(
        `${personB.full_name} là ${getSpouseRole(personB).toLowerCase()} của ${b.full_name}`,
      );
    return applyFounderTerms(
      { ...res, description: `Thông qua hôn nhân của ${through}` },
      personA,
      personB,
      parentMap,
      spouseMap,
      personsMap,
    );
  }
  for (const id of spousesA) {
    const res = viaMarriage(id, personB.id);
    if (res) return res;
  }
  for (const id of spousesB) {
    const res = viaMarriage(personA.id, id);
    if (res) return res;
  }
  for (const idA of spousesA) {
    for (const idB of spousesB) {
      const res = viaMarriage(idA, idB);
      if (res) return res;
    }
  }

  // Có thể nối qua nhiều cuộc hôn nhân dù không có quy tắc xưng hô.
  // Dùng cùng điểm nối giữa các chi, không suy ra vai vế từ đường này.
  const links = new Map<string, { id: string; relation: string }[]>();
  function link(from: string, id: string, relation: string) {
    const list = links.get(from) ?? [];
    list.push({ id, relation });
    links.set(from, list);
  }
  for (const { person_a: a, person_b: b, type } of relationships) {
    if (!personsMap.has(a) || !personsMap.has(b)) continue;
    if (type === "marriage") {
      link(a, b, "Vợ chồng");
      link(b, a, "Vợ chồng");
    } else if (type === "biological_child" || type === "adopted_child") {
      link(a, b, "Con");
      link(b, a, "Cha hoặc mẹ");
    }
  }
  for (const [head, parents] of parentMap) {
    if (!parents.includes(COMMON_FOUNDER_ID)) continue;
    link(head, COMMON_FOUNDER_ID, "Tổ chung theo quy ước của dòng họ");
    link(COMMON_FOUNDER_ID, head, "Người đứng đầu chi");
  }
  const previous = new Map([[personA.id, { from: "", relation: "" }]]);
  for (const from of previous.keys()) {
    if (from === personB.id) break;
    for (const { id, relation } of links.get(from) ?? []) {
      if (!previous.has(id)) previous.set(id, { from, relation });
    }
  }
  const route = [];
  for (let id = personB.id; id && previous.has(id);) {
    const step = previous.get(id)!;
    route.push({ id, relation: step.relation });
    id = step.from;
  }
  return {
    aCallsB: "Chưa xác định",
    bCallsA: "Chưa xác định",
    route: route.length ? route.reverse() : undefined,
    description: route.length
      ? "Hai người có liên hệ gia đình nhưng chưa xác định được cách gọi."
      : "Không tìm thấy đường nối giữa hai người trong gia phả.",
    distance: -1,
    pathLabels: [],
  };
}
