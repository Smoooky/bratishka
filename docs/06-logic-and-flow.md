# 06. Логика, поток и состояние (Logic & Flow): «БРАТИШКА»

> **Назначение:** связать диалоги (`05`), системы (`02`) и техспеку (`04`) в одну исполнимую схему: состояния, триггеры, флаги, чекпоинты, переходы и концовки.
> **Статус:** ✅ структура; ⬜ открытые пункты — в §7.
> **Источник истины:** числа — `02-game-design.md`, реплики — `05-dialogues.md`, поля сейва — `04-tech-spec.md` §3.

---

## 1. Глобальный поток состояний

```text
Boot → Title
Title → New Game → Act 0 → Act I → … → Act VI → Ending → Titles → Title
Title → Continue → сохранённый акт
Title → Act Select (после первого прохождения) → выбранный акт
Play ⇄ Dialog / Cutscene / Pause
Play → Death / GameOverTimer → последний чекпоинт
```

| Состояние | Что делает | Таймер |
| :--- | :--- | :--- |
| `Title` | меню: новая игра, продолжить, выбор акта, настройки, выход | — |
| `Play(act)` | геймплей по `ActConfig` | идёт (кроме Акта 0) |
| `Dialog` | окно диалога, выборы | пауза |
| `Cutscene` | движковый таймлайн, ввод заблокирован | пауза |
| `Pause` | меню паузы | пауза |
| `Death` | экран смерти → загрузка чекпоинта | пауза |
| `GameOverTimer` | «Ты не успел» → загрузка чекпоинта | остановлен |
| `Ending` | светлая / нейтральная / тёмная концовка | остановлен |
| `Titles` | титры → `Title` | — |

---

## 2. Переходы, сохранения и провалы

### 2.1. `act_transition(n)`
1. Записать `SaveState` (автосейв).
2. Загрузить `ActConfig` акта `n`.
3. Поставить чекпоинт «старт акта».
4. Выставить `timeMinutes` на стартовое время акта (`02` §5.6).

### 2.2. Чекпоинты
* Старт каждого акта.
* Перед каждым мини-боссом (см. §5).
* Чекпоинт — полный снимок: HP, стамина, голод, деньги, Карма, Розыск, время, предметы, флаги, позиция.
* Смерть → загрузка снимка: HP полный, состояние мира на момент чекпоинта, таймер откатывается.

### 2.3. Провалы
| Причина | Что происходит |
| :--- | :--- |
| `HP = 0` | `Death` → загрузка последнего чекпоинта |
| `timeMinutes >= 1440` до победы над Бергманом | `GameOverTimer` («Ты не успел») → чекпоинт |
| Победа над Бергманом | время принудительно `1440`, запуск концовки |
| Задержание полицией | выбор «взятка / сопротивление»; потеря боя = смерть → чекпоинт |

### 2.4. Политика сейва
* Автосейв на старте акта и на чекпоинте босса.
* `Continue` грузит последний автосейв.
* Миграция по `SaveState.version` (`04` §6.1).

### 2.5. `Act Select` — пресеты старта
Открывается после первого прохождения. Нейтральный прогон, без флагов прошлых актов.

| Акт | money | karma | heat | inventory | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | `1 500` | 0 | 0 | `FATHER_WATCH` | — |
| I | `3 000` | 0 | 0 | `FATHER_WATCH` | `act0_done` |
| II | `10 000` | 0 | 0 | — | — |
| III | `25 000` | 0 | 0 | — | — |
| IV | 0 | 0 | 0 | — | `moneyCounterBroken`, `act3_done` |
| V | 0 | 0 | 0 | — | `act4_done` |
| VI | 0 | 0 | 0 | — | `act5_done` |

* Ачивки в `Act Select` разрешены; концовка зависит от фактической Кармы/Розыска.

### 2.6. Кат-сцены
* Первый просмотр — полный.
* Повторный — кнопка «Пропустить»; ID сцены пишется в `seenCutscenes[]`.
* Пропуск не меняет флаги и эффекты: они применяются на входе/выходе сцены.

---

## 3. Состояние и реестр флагов

### 3.1. Поля `SaveState`
`version`, `currentAct`, `hp`, `stamina`, `hunger`, `money`, `moneyCounterBroken`, `karma`, `policeHeat`, `timeMinutes`, `vehicle`, `checkpoint`, `inventory[]`, `flags{}`, `completed`, `ending`, `seenCutscenes[]`, `memories[]`.

### 3.2. Флаги: гейты и записи
**Гейт** — влияет на доступный контент. **Запись** — только для ачивок/статистики.

| Флаг | Тип | Ставится | Читается |
| :--- | :--- | :--- | :--- |
| `intro_call_seen` | запись | звонок Тимура | — |
| `act0_started` | запись | старт Акта 0 | — |
| `act0_order1_done` | **гейт** | заказ 1 | открывает двор/задиру |
| `act0_drunk_beaten` | **гейт** | победа над задирой | открывает заказ 2 |
| `act0_stroller_helped` | запись | помочь с коляской | — |
| `act0_scooter_taken` | запись | взять самокат | — |
| `act0_order3_done` | **гейт** | заказ 3 | открывает финал смены |
| `act0_done` | **гейт** | финал Акта 0 | старт Акта I, туториал off |
| `act1_plov_taken` | **гейт** | «Взять заказ» | активирует `PLOV_DELIVERY` |
| `act1_plov_delivered` | запись | доставка плова | ачивка `honest_courier` |
| `act1_alley_deal` | **гейт** | взять пакет | реплика Решалы в Акте III |
| `act1_met_dealer` | запись | любой выбор в арке | — (кандидат на удаление) |
| `act1_taxi_helped` | **гейт** | вытолкнуть такси | опция таксиста в Акте II |
| `act1_watch_pawned` | **гейт** | заложить часы | светлый финал без сцены часов |
| `act1_watch_kept` | **гейт** | сохранить часы | сцена часов + `family_heirloom` |
| `act1_metro_let_in` | запись | высокая Карма у метро | — (кандидат на использование) |
| `act1_metro_denied` | запись | низкая Карма у метро | — |
| `act1_collector_beaten` | запись | победа над коллектором | — |
| `act2_started` | запись | старт Акта II | — |
| `act2_torpeda_beaten` | запись | победа в дуэли | — |
| `act2_torpeda_paid` | запись | откуп | — |
| `act2_service_pass` | запись | служебный проход | — |
| `act2_taxi_shortcut` | запись | путь с таксистом | — |
| `act2_passenger_helped` | **гейт** | помощь пассажиру | блокирует подкрепление боссу (при `heat < 2`) |
| `act2_wallet_stolen` | запись | кража кошелька | — |
| `act2_torpeda_boss_beaten` | запись | победа над перехватчиком | — |
| `act2_done` | **гейт** | выход к «Арбатской» | переход в Акт III |
| `act3_started` | запись | старт Акта III | — |
| `act3_child_helped` | запись | помочь ребёнку | — |
| `act3_bodyguard_beaten` | **гейт** | победа над телохранителем | открывает сцену слома |
| `act3_break` | **гейт** | «Отдать деньги» | запускает слом счётчика |
| `act3_done` | **гейт** | слом счётчика | переход в Акт IV |
| `act4_started` | запись | старт Акта IV | — |
| `act4_guards_beaten` | **гейт** | победа над охраной | фаза внедорожника |
| `act4_suv_beaten` | **гейт** | 3 окна по командиру | сцена бегства |
| `act4_boss_escaped` | запись | командир сбежал | — |
| `act4_done` | **гейт** | выход к реке | переход в Акт V |
| `act5_started` | запись | старт Акта V | — |
| `act5_bandage_self` | запись | бинт себе | — |
| `act5_injured_helped` | запись | бинт раненому | выдаёт `act5_gate_key` |
| `act5_gate_used` | запись | прошёл через ворота | — |
| `act5_boss_beaten` | **гейт** | победа над главой охраны | выход к Сити |
| `act5_done` | **гейт** | мост пройден | переход в Акт VI |
| `act6_started` | запись | старт Акта VI | — |
| `act6_guest_helped` | запись | помочь гостю | — |
| `act6_timur_free` | **гейт** | кат-сцена Тимура | фаза 2 |
| `act6_timur_helps` | запись | Тимур — союзник | — |
| `act6_phase2` | запись | вторая фаза | — |
| `act6_boss_escaped` | **гейт** | вертолёт | выбор концовки |
| `act6_done` | **гейт** | финал боя | `ending_branch` |
| `light_ending` / `neutral_ending` / `dark_ending` | запись | концовка | ачивки, `completed` |
| `completed` | запись | любая концовка | открывает `Act Select` |

### 3.3. Предметы
| ID | Где получить | Где тратится | Эффект |
| :--- | :--- | :--- | :--- |
| `FATHER_WATCH` | старт игры | ломбард (Акт I) | залог `+12 000 ₽`; иначе сцена в светлом финале |
| `PLOV` | чайхана, «Взять заказ» | `PLOV_DELIVERY` | `+15 000 ₽`, `+5 Кармы` |
| `HOT_TEA` | чайхана / житель | по использованию | `+35 HP`, `+15` голода |
| `SAMSA` | чайхана | по использованию | `+60 HP`, `+40` голода |
| `MANDARIN` | жителька, ящики/урны | по использованию | `+20 HP`, `+15` голода |
| `SEALED_PACKAGE` | Решала, «Взять пакет» | ломбард (авто) | оплата уже получена; предмет снимается |
| `BANDAGE` | старт Акта V | раненый или себя | `+20 HP` или ключ `act5_gate_key` |
| `act5_gate_key` | раненый (помощь) | сервисные ворота | пропуск волны 2 |

---

## 4. Поток по актам

> Обозначения: **О** — обязательный, **ОП** — опциональный. Триггеры `zone`/`interactable` — из `ActConfig`.

### 4.1. Акт 0 «Обычная смена» (22:25–22:35, без таймера)
| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_act0_start` | О | — | `act0_started` |
| 2 | `interactable: ORDER1_DOOR` | `dlg_act0_order1` | О | — | `act0_order1_done` |
| 3 | `zone: COURTYARD` (после 2) | `dlg_act0_drunk` | О | после боя | `act0_drunk_beaten` |
| 4 | `interactable: ORDER2_DOOR` (после 3) | `dlg_act0_order2` | О | help / ignore | `act0_stroller_helped` |
| 5 | `interactable: CHAIKHANA` | `dlg_act0_food` | ОП | — | — |
| 6 | `interactable: SCOOTER` | `dlg_act0_scooter` | ОП | — | `act0_scooter_taken` |
| 7 | `interactable: ORDER3_DOOR` | `dlg_act0_order3` | О | — | `act0_order3_done` |
| 8 | `auto` после 7 у чайханы | `dlg_act0_finale` | О | `dlg_intro_call` (Акт I) | `act0_done` |

### 4.2. Акт I «Южное Бутово» (22:35–23:00)
Улица линейная; квесты опциональны, метро обязательно.

| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_intro_call` | О | — | `intro_call_seen` |
| 2 | `interactable: CHAIKHANA` | `dlg_ali_start` | ОП | deliver → `PLOV_DELIVERY`; steal → `dlg_ali_stolen` | `act1_plov_taken` |
| 3 | `interactable: PLOV_DELIVERY` | `dlg_plov_delivery` | ОП | — | `act1_plov_delivered` |
| 4 | `interactable: ALLEY_DEALER` | `dlg_alley_dealer` | ОП | take / refuse | `act1_alley_deal`, `act1_met_dealer` |
| 5 | `interactable: TAXI` | `dlg_stuck_taxi` | ОП | push / rob | `act1_taxi_helped` |
| 6 | `interactable: PAWNSHOP` | `dlg_pawnshop` | ОП | pawn / keep | `act1_watch_pawned` / `act1_watch_kept` |
| 7 | `interactable: METRO_ENTRANCE` | `dlg_metro_duty` | О | `karma >= 20` → переход; иначе → 8 | `act1_metro_let_in` / `act1_metro_denied` |
| 8 | `boss` | `dlg_collector_act1` | О (при Карме < 20) | победа → Акт II | `act1_collector_beaten` |

### 4.3. Акт II «Метро» (23:05–23:20)
| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_act2_arrival` | О | — | `act2_started` |
| 2 | `zone: ESCALATOR` | `dlg_torpeda_extortion` | О | fight / pay / service / taxi | `act2_*` |
| 3 | `zone: WAGON` | `dlg_passenger_wagon` | О | help / ignore / steal | `act2_passenger_helped` / `act2_wallet_stolen` |
| 4 | `boss` | `dlg_torpeda_boss` | О | победа → 5 | `act2_torpeda_boss_beaten` |
| 5 | `zone: PLATFORM_EXIT`, `heat >= 2` | `dlg_act2_cordon` | ОП | bribe / resist | — |
| 6 | `auto` | `dlg_act2_exit` | О | Акт III | `act2_done` |

### 4.4. Акт III «Старый Арбат» (23:25–23:35)
| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_act3_arrival` | О | — | `act3_started` |
| 2 | `zone: CROWD` | `dlg_child` | ОП | help / pass | `act3_child_helped` |
| 3 | `boss` | `dlg_bodyguard` | О | победа → 4 | `act3_bodyguard_beaten` |
| 4 | `cutscene` | `dlg_break` | О | «Отдать деньги» → `dlg_break_scene` | `act3_break` |
| 5 | `auto` | `dlg_act3_aftermath` | О | Акт IV | `act3_done` |

### 4.5. Акт IV «Новый Арбат» (23:38–23:45)
| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_act4_arrival` | О | — | `act4_started` |
| 2 | `zone: FIRST_WAVE` | `dlg_act4_guards` | О | 2 волны → 3 | — |
| 3 | `zone: ROUTE_SWITCH_1..3` | `dlg_act4_route` | ОП | — | — |
| 4 | `boss` | `dlg_act4_boss` | О | фаза 1 → 5 | `act4_guards_beaten` |
| 5 | `auto` | `dlg_act4_suv` | О | фаза 2 → 6 | `act4_suv_beaten` |
| 6 | `auto` | `dlg_act4_escape` | О | Акт V | `act4_boss_escaped`, `act4_done` |

### 4.6. Акт V «Набережная» (23:48–23:55)
| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_act5_arrival` | О | — | `act5_started` |
| 2 | `zone: EMBANKMENT_1` | `dlg_act5_wave1` | О | после боя | — |
| 3 | `zone: INJURED_MAN` | `dlg_act5_injured` | О | self / help | `act5_bandage_self` / `act5_injured_helped` |
| 4 | `zone: EMBANKMENT_2` | `dlg_act5_wave2` | О | ключ → обход; иначе бой | `act5_gate_used` |
| 5 | `zone: EMBANKMENT_3` | `dlg_act5_wave3` | О | после боя | — |
| 6 | `boss` | `dlg_act5_boss` | О | победа → 7 | `act5_boss_beaten` |
| 7 | `auto` | `dlg_act5_after` | О | Акт VI | `act5_done` |

### 4.7. Акт VI «Москва-Сити» (23:56–00:00)
| # | Триггер | Узел | Тип | Переход | Флаги |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `auto` | `dlg_act6_arrival` | О | — | `act6_started` |
| 2 | `zone: ELEVATOR_DOORS` | `dlg_act6_guest` | ОП | help / push | `act6_guest_helped` |
| 3 | `boss` | `dlg_act6_boss` | О | фаза 1, HP ~60% → 4 | — |
| 4 | `cutscene` | `dlg_act6_timur` | О | HP < 50% → 5 | `act6_timur_free`, `act6_timur_helps` |
| 5 | `auto` | `dlg_act6_phase2` | О | HP 0 → 6 | `act6_phase2` |
| 6 | `auto` | `dlg_act6_escape` | О | `ending_branch` | `act6_boss_escaped`, `act6_done` |

### 4.8. Воспоминания
| ID | Акт | Триггер | Тип |
| :--- | :--- | :--- | :--- |
| `mem_box` | 0 | `auto` после старта | сюжет |
| `mem_watch` | I | осмотр часов / ломбард | предмет |
| `mem_ali` | I | чайник в чайхане | место |
| `mem_yard` | I | велосипед во дворе | место |
| `mem_metro` | II | первый эскалатор | место |
| `mem_phone` | III | после разбитого телефона | сюжет |
| `mem_roof` | VI | перила террасы | место |

* Первый просмотр — полный, повторный — пропуск (§2.6).
* Бонусы — `08-memories.md` §3, `07-balance.md` §11.
* `memories[]` хранит ID просмотренных; все 7 → ачивка `family_album`.

---

## 5. Чекпоинты по актам

| Акт | Старт | Перед боссом | Дополнительно |
| :--- | :--- | :--- | :--- |
| 0 | ✅ | — | после задиры (мягкий туториал) |
| I | ✅ | метро (коллектор) | — |
| II | ✅ | перехватчик | — |
| III | ✅ | телохранитель | после сцены слома |
| IV | ✅ | командир | — |
| V | ✅ | глава охраны | — |
| VI | ✅ | Бергман | — |

---

## 6. Выбор концовки

После `dlg_act6_escape`:

```text
timeMinutes = 1440
if karma <= -20 or policeHeat == 3:
    dark
elif karma >= 20:
    light
else:
    neutral
```

* **Светлая:** если `act1_watch_kept` — сцена часов + ачивка `family_heirloom`.
* **Нейтральная:** без дополнительных условий.
* **Тёмная:** полиция внизу, «Беги. Дальше я сам».
* Любая концовка ставит `completed = true`, открывает `Act Select`.

---

## 7. Принятые решения по логике

1. **Акт I — свободный проход:** квесты опциональны, метро обязательно. Игрок может прийти к посреднику с любой суммой.
2. **`Act Select`** — пресеты из §2.5.
3. **Кат-сцены** — пропуск после первого просмотра (§2.6).
4. **Флаги без чтения** (`act1_met_dealer`, `act1_metro_let_in`, `act2_service_pass` и т.п.) остаются как record для будущих ачивок; на геймплей не влияют.
5. **Задержание:** взятка или сопротивление; потеря боя = смерть/чекпоинт. Отдельного экрана ареста нет.
6. **«Смена закрыта»** — строка в `dlg_act0_finale`, отдельный экран не нужен.
