import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DialogsFileSchema } from '../src/contracts/dialog';
import { ActConfigSchema, type ActConfig } from '../src/contracts/act-config';
import { MemoriesFileSchema } from '../src/contracts/memory';
import { ObjectsFileSchema } from '../src/contracts/objects';

const C = join(process.cwd(), 'content');
const dialogs = DialogsFileSchema.parse(JSON.parse(readFileSync(join(C, 'dialogs.json'), 'utf-8')));
const acts: ActConfig[] = readdirSync(join(C, 'acts'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => ActConfigSchema.parse(JSON.parse(readFileSync(join(C, 'acts', f), 'utf-8'))));
const memories = MemoriesFileSchema.parse(JSON.parse(readFileSync(join(C, 'memories.json'), 'utf-8')));
const objects = ObjectsFileSchema.parse(JSON.parse(readFileSync(join(C, 'objects.json'), 'utf-8')));

const ids = new Set(dialogs.dialogs.map((d) => d.id));
const KNOWN_SPAWNS = new Set([
  'GOPNIK', 'DRUNK', 'PICKPOCKET', 'COLLECTOR', 'PPS', 'CLUB_GUARD', 'BRIGADIER',
  'DYNAMIC_BY_HEAT', 'SUV',
  'BOSS_COLLECTOR', 'BOSS_TORPEDA', 'BOSS_BODYGUARD', 'BOSS_COMMANDER', 'BOSS_BRIDGE', 'BOSS_BERGMAN',
]);

describe('Целостность контента (авто-QA)', () => {
  it('все next-ссылки выборов резолвятся', () => {
    for (const d of dialogs.dialogs) {
      for (const c of d.choices ?? []) {
        if (c.next) expect(ids.has(c.next), `${d.id} → ${c.next}`).toBe(true);
      }
    }
  });

  it('все onEnd dlg_*-ссылки резолвятся', () => {
    for (const d of dialogs.dialogs) {
      if (d.onEnd?.startsWith('dlg_')) expect(ids.has(d.onEnd), `${d.id} → ${d.onEnd}`).toBe(true);
    }
  });

  it('все interactable.dialogId резолвятся', () => {
    for (const a of acts) {
      for (const it of a.interactables) {
        if (it.dialogId) expect(ids.has(it.dialogId), `${a.actId}:${it.id} → ${it.dialogId}`).toBe(true);
      }
    }
  });

  it('есть конфиги всех актов 0..6', () => {
    expect(acts.map((a) => a.actId)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('зоны, на которые ссылаются диалоги/воспоминания, объявлены', () => {
    const zoneIds = new Set(acts.flatMap((a) => a.zones.map((z) => z.id)));
    const needed = new Set<string>();
    for (const d of dialogs.dialogs) if (d.trigger?.type === 'zone' && d.trigger.id) needed.add(d.trigger.id);
    for (const m of memories.memories) if (m.trigger.type === 'zone' && m.trigger.id) needed.add(m.trigger.id);
    for (const z of needed) expect(zoneIds.has(z), `зона ${z} не объявлена ни в одном акте`).toBe(true);
  });

  it('типы спавна известны', () => {
    for (const a of acts) {
      for (const w of a.waves) {
        for (const s of w.spawns) expect(KNOWN_SPAWNS.has(s.type), `${a.actId}: ${s.type}`).toBe(true);
      }
    }
  });

  it('объекты окружения привязаны к существующим актам', () => {
    const actIds = new Set(acts.map((a) => a.actId));
    for (const o of objects.objects) expect(actIds.has(o.act), `объект акта ${o.act}`).toBe(true);
  });

  it('каждый акт имеет хотя бы одну волну или босса (не пустая кишка)', () => {
    for (const a of acts) {
      expect(a.waves.length + a.interactables.length, `акт ${a.actId} пуст`).toBeGreaterThan(0);
    }
  });

  it('в каждом акте есть секретная зона с наградой (docs/16 §5.5)', () => {
    for (const a of acts) {
      expect(
        a.zones.some((z) => /SECRET|STASH/.test(z.id)),
        `акт ${a.actId} — нет зоны *_SECRET`,
      ).toBe(true);
    }
  });
});
