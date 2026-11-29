/**
 * Валидатор контента: сверяет все JSON-файлы из content/ с zod-схемами
 * из src/contracts/. Дополнительно проверяет ссылочную целостность:
 * дубликаты id, соответствие actId имени файла, ссылки диалогов на
 * интерактивные объекты/зоны и переходы между узлами диалогов.
 *
 * Запуск: npx tsx scripts/validate-content.ts
 * Код выхода 1 при любой ошибке.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { ZodTypeAny } from 'zod';
import { ActConfigSchema, type ActConfig } from '../src/contracts/act-config';
import { DialogsFileSchema, type DialogsFile } from '../src/contracts/dialog';
import { MemoriesFileSchema, type MemoriesFile } from '../src/contracts/memory';
import { ObjectsFileSchema } from '../src/contracts/objects';

const contentDir = join(import.meta.dirname, '..', 'content');

type ContentKind = 'dialogs' | 'memories' | 'objects' | 'act';

interface ParsedFile {
  /** Путь относительно content/, всегда через `/`. */
  rel: string;
  data: unknown;
}

const errors: string[] = [];
const parsed = new Map<string, ParsedFile>();

function report(rel: string, message: string): void {
  errors.push(`${rel}: ${message}`);
}

/** Схема по относительному пути. undefined — файл не покрыт контрактами. */
function schemaFor(rel: string): { schema: ZodTypeAny; kind: ContentKind } | undefined {
  if (rel === 'dialogs.json') return { schema: DialogsFileSchema, kind: 'dialogs' };
  if (rel === 'memories.json') return { schema: MemoriesFileSchema, kind: 'memories' };
  if (rel === 'objects.json') return { schema: ObjectsFileSchema, kind: 'objects' };
  if (/^acts\/[^/]+\.json$/.test(rel)) return { schema: ActConfigSchema, kind: 'act' };
  return undefined;
}

/** Рекурсивно собирает пути всех .json в content/. */
function collectJsonFiles(dir: string, base = ''): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...collectJsonFiles(join(dir, entry.name), rel));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      files.push(rel);
    }
  }
  return files;
}

function validateFile(rel: string): void {
  const target = schemaFor(rel);
  if (!target) {
    report(rel, 'для этого JSON нет схемы в src/contracts/');
    return;
  }

  let data: unknown;
  try {
    data = JSON.parse(readFileSync(join(contentDir, rel), 'utf-8'));
  } catch (e) {
    report(rel, `невалидный JSON — ${(e as Error).message}`);
    return;
  }

  const result = target.schema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join('.') : '(корень)';
      report(rel, `${path}: ${issue.message}`);
    }
    return;
  }

  parsed.set(rel, { rel, data: result.data });
  console.log(`✅ ${relative(process.cwd(), join(contentDir, rel))}`);
}

function duplicates<T extends { id: string }>(items: T[], label: string): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) dupes.add(item.id);
    seen.add(item.id);
  }
  return [...dupes].map((id) => `${label}: дубликат id «${id}»`);
}

/** Проверки, которые нельзя выразить схемой отдельного файла. */
function validateCrossReferences(): void {
  const dialogs = parsed.get('dialogs.json')?.data as DialogsFile | undefined;
  const memories = parsed.get('memories.json')?.data as MemoriesFile | undefined;
  const acts: ActConfig[] = [];
  const actIds = new Set<number>();

  for (const [rel, file] of parsed) {
    if (schemaFor(rel)?.kind !== 'act') continue;
    const act = file.data as ActConfig;

    const nameMatch = /^acts\/act(\d+)\.json$/.exec(rel);
    if (nameMatch && Number(nameMatch[1]) !== act.actId) {
      report(rel, `actId ${act.actId} не совпадает с именем файла (ожидался ${nameMatch[1]})`);
    }
    if (actIds.has(act.actId)) {
      report(rel, `акт ${act.actId} уже объявлен в другом файле`);
    }
    actIds.add(act.actId);
    acts.push(act);

    for (const message of duplicates(act.interactables, 'interactables')) report(rel, message);
    for (const message of duplicates(act.zones, 'zones')) report(rel, message);
  }

  const interactablesByAct = new Map<number, Set<string>>();
  const zonesByAct = new Map<number, Set<string>>();
  for (const act of acts) {
    interactablesByAct.set(act.actId, new Set(act.interactables.map((i) => i.id)));
    zonesByAct.set(act.actId, new Set(act.zones.map((z) => z.id)));
  }

  const dialogIds = new Set((dialogs?.dialogs ?? []).map((node) => node.id));

  if (dialogs) {
    for (const node of dialogs.dialogs) {
      const where = `dialogs.json → ${node.id}`;
      const trigger = node.trigger;
      if (trigger?.id && (trigger.type === 'interactable' || trigger.type === 'zone')) {
        const pool = trigger.type === 'interactable' ? interactablesByAct : zonesByAct;
        if (!pool.get(node.act)?.has(trigger.id)) {
          report(where, `триггер ${trigger.type} «${trigger.id}» не найден в акте ${node.act}`);
        }
      }
      if (node.onEnd?.startsWith('dlg_') && !dialogIds.has(node.onEnd)) {
        report(where, `onEnd ссылается на несуществующий узел «${node.onEnd}»`);
      }
      for (const choice of node.choices ?? []) {
        if (choice.next?.startsWith('dlg_') && !dialogIds.has(choice.next)) {
          report(where, `выбор «${choice.id}» ссылается на несуществующий узел «${choice.next}»`);
        }
      }
    }
  }

  if (memories) {
    for (const scene of memories.memories) {
      const trigger = scene.trigger;
      if (trigger.id && (trigger.type === 'interactable' || trigger.type === 'zone')) {
        const pool = trigger.type === 'interactable' ? interactablesByAct : zonesByAct;
        if (!pool.get(scene.act)?.has(trigger.id)) {
          report(
            `memories.json → ${scene.id}`,
            `триггер ${trigger.type} «${trigger.id}» не найден в акте ${scene.act}`,
          );
        }
      }
    }
  }

  for (const act of acts) {
    for (const interactable of act.interactables) {
      if (interactable.dialogId && !dialogIds.has(interactable.dialogId)) {
        report(
          `acts/act${act.actId}.json → ${interactable.id}`,
          `dialogId «${interactable.dialogId}» не найден в dialogs.json`,
        );
      }
    }
  }
}

const files = collectJsonFiles(contentDir);
if (files.length === 0) {
  console.error(`В content/ не найдено ни одного JSON-файла (${contentDir})`);
  process.exit(1);
}

for (const rel of files) validateFile(rel);

// Семантику имеет смысл проверять только на успешно разобранных данных.
if (errors.length === 0) validateCrossReferences();

if (errors.length > 0) {
  console.error(`\n❌ Валидация не пройдена: ошибок ${errors.length}`);
  for (const message of errors) console.error(`   • ${message}`);
  process.exit(1);
}

console.log(`\n✅ Валидация пройдена: файлов ${files.length}, ошибок нет.`);
