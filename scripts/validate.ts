/**
 * Валидатор контента (T0, C-03).
 * Проверяет content/dialogs.json, content/memories.json и content/acts/*.json
 * по zod-схемам из src/contracts. Падает с кодом 1 при любой ошибке.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ZodTypeAny } from 'zod';
import { DialogsFileSchema } from '../src/contracts/dialog';
import { ActConfigSchema } from '../src/contracts/act-config';
import { MemoriesFileSchema } from '../src/contracts/memory';
import { ObjectsFileSchema } from '../src/contracts/objects';

const contentDir = join(import.meta.dirname, '..', 'content');

let errorCount = 0;

function checkFile(filePath: string, schema: ZodTypeAny): void {
  const rel = filePath.replace(process.cwd() + '/', '');
  if (!existsSync(filePath)) {
    console.log(`—  ${rel}: нет файла, пропуск`);
    return;
  }
  try {
    const data: unknown = JSON.parse(readFileSync(filePath, 'utf-8'));
    const result = schema.safeParse(data);
    if (result.success) {
      console.log(`✅ ${rel}`);
    } else {
      errorCount += result.error.issues.length;
      console.error(`❌ ${rel}`);
      for (const issue of result.error.issues) {
        console.error(`   ${issue.path.join('.')}: ${issue.message}`);
      }
    }
  } catch (e) {
    errorCount += 1;
    console.error(`❌ ${rel}: не JSON — ${(e as Error).message}`);
  }
}

checkFile(join(contentDir, 'dialogs.json'), DialogsFileSchema);
checkFile(join(contentDir, 'memories.json'), MemoriesFileSchema);
checkFile(join(contentDir, 'objects.json'), ObjectsFileSchema);

const actsDir = join(contentDir, 'acts');
if (existsSync(actsDir)) {
  for (const name of readdirSync(actsDir).filter((n) => n.endsWith('.json')).sort()) {
    checkFile(join(actsDir, name), ActConfigSchema);
  }
}

if (errorCount > 0) {
  console.error(`\nВалидация провалена: ошибок ${errorCount}`);
  process.exit(1);
}
console.log('\nВалидация контента пройдена.');
