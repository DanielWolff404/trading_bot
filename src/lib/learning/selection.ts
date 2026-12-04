import { db } from "./db";
import { LearningError } from "./import";
import { collectionId } from "./types";

const inCollection = { source: { collectionId } };

export async function savedFindingSelection() {
  const rows = await db.learningFinding.findMany({
    where: { ...inCollection, selectedForStrategy: true },
    select: { id: true },
  });
  return { ids: rows.map(({ id }) => id) };
}

export async function saveFindingSelection(clear: boolean, add: string[], remove: string[]) {
  await db.$transaction(async (transaction) => {
    if (clear || remove.length) {
      await transaction.learningFinding.updateMany({
        where: { ...inCollection, selectedForStrategy: true, ...(clear ? {} : { id: { in: remove } }) },
        data: { selectedForStrategy: false },
      });
    }
    const ids = [...new Set(add)];
    if (!ids.length) return;
    const updated = await transaction.learningFinding.updateMany({
      where: { ...inCollection, id: { in: ids }, provenance: "source", approval: { not: "rejected" },
        verification: { path: "$.support", equals: "direct" } },
      data: { selectedForStrategy: true },
    });
    if (updated.count !== ids.length) {
      throw new LearningError("Some findings are no longer verified. Uncheck them or clear the selection, then try again.", 422);
    }
  });
  return { ok: true };
}
