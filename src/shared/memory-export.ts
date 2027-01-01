import { blood } from './blood.ts';
import { areaLabels, memoryAreas, type MemoryView } from './memory.ts';

export function memoryFileName(exported: Date) {
  return blood.text('text_memory_filename', exported.toISOString());
}

export function memoryMarkdown(view: MemoryView, exported: Date) {
  return blood.text(
    'text_memory_markdown',
    JSON.stringify({
      exported: exported.toISOString(),
      areas: memoryAreas.map((area) => ({ area, label: areaLabels[area] })),
      saving: view.saving,
      sensitive: view.sensitive,
      notes: view.notes,
      archive: view.archive,
      skills: view.skills.map(({ name, description, body, updated }) => ({
        name,
        description,
        body,
        date: updated,
      })),
      retired: view.skillArchive.map(({ name, description, body, archived }) => ({
        name,
        description,
        body,
        date: archived,
      })),
      added: view.addedSkills.map(({ name, description, body, source, added }) => ({
        name,
        description,
        body,
        source,
        date: added,
      })),
    }),
  );
}
