# Wildbond game design

Wildbond is an original monster-taming RPG. You are a tamer in Sunmeadow, fighting beside your creatures rather than behind them.

## Elements (8 + neutral)
Fire > Nature > Water > Fire · Earth > Lightning > Water · Wind > Nature and Earth · Light ⇄ Dark.
Strong ×1.5, weak ×0.67, and a skill matching the user's element ×1.2.

## Rarities
Common, Uncommon, Rare, Epic, Legendary, Mythical. Rarity sets the stat multiplier, max level, skill slots, capture difficulty and gold bonus (`packages/shared/src/rarities.ts`).

## Classes
| Class | Role | Notes |
|---|---|---|
| Vanguard | Defender | Shields, taunt, high DEF |
| Mystic | Healer | Heals, cleanses, shields |
| Striker | Damage | Fast, armour-piercing blows |
| Beastcaller | Tamer | Empowers pets; seals 25% stronger |

## Formulas (`formulas.ts`, `combat/engine.ts`)
- Creature HP = ⌊(base·2 + IV)·L/100·rarity⌋ + L + 12; other stats = ⌊(base·2 + IV)·L/100·rarity⌋ + 5.
- XP to next level = ⌊6L² + 24⌋.
- Damage = ((2L/5 + 2)·Power·ATK/DEF)/50 + 2, then element, same-element bonus, passives, crit ×1.5, defend ×0.5, bleed ×1.1, freeze ×1.2, and a 90–100% random roll.
- Capture chance = rarity × (1 − 0.75·HP%) × level factor × seal × class bonus (×1.35 if asleep, stunned or frozen), clamped to 2–95%.
- Status ticks: burn 6% (and ATK down), poison 8%, bleed 5%, regen +8% of max HP.

## Sunmeadow
| Area | Levels | Notes |
|---|---|---|
| Sunmeadow Village | — | Elder Maple, Sage Rowan (evolution), Quartermaster Bram (supplies), healing spring |
| West Meadow | 2–5 | Solo encounters |
| East Meadow | 4–8 | Up to 2 at once |
| Dusk Thicket | 8–13 | Up to 3; Warden Ilex (boss), Aurelion (legendary, after Ilex) |

## Progression loop
Train in the meadows, bond with new creatures, evolve them at Sage Rowan (starters at level 14), and beat Warden Ilex for the Grove Badge. That opens Aurelion, who can be bound once weakened in phase 2.
