/** Achievements: measured from a snapshot of the character, so they are never missed and never counted twice. */
export type Metric =
  | 'level' | 'battlesWon' | 'caught' | 'dex' | 'steps' | 'bosses' | 'dungeonClears' | 'friends'
  | 'guild' | 'trades' | 'summons' | 'enhance' | 'quests';
export interface AchievementDef { id: string; name: string; desc: string; metric: Metric; target: number; gems: number; icon: string }

const a = (id: string, name: string, desc: string, metric: Metric, target: number, gems: number, icon: string): AchievementDef => ({ id, name, desc, metric, target, gems, icon });
export const ACHIEVEMENTS: AchievementDef[] = [
  a('first_win', 'First Victory', 'Win a battle.', 'battlesWon', 1, 10, '⚔'),
  a('battles_50', 'Seasoned', 'Win 50 battles.', 'battlesWon', 50, 30, '⚔'),
  a('battles_250', 'Veteran', 'Win 250 battles.', 'battlesWon', 250, 80, '⚔'),
  a('catch_1', 'First Bond', 'Bond with a wild creature.', 'caught', 1, 10, '◎'),
  a('catch_25', 'Bondmaker', 'Bond with 25 wild creatures.', 'caught', 25, 50, '◎'),
  a('dex_20', 'Field Notes', 'Fill 20 Bondex entries.', 'dex', 20, 50, '📖'),
  a('dex_40', 'Naturalist', 'Fill 40 Bondex entries.', 'dex', 40, 120, '📖'),
  a('level_10', 'Rising Tamer', 'Reach level 10.', 'level', 10, 20, '★'),
  a('level_20', 'Proven Tamer', 'Reach level 20.', 'level', 20, 40, '★'),
  a('level_30', 'Master Tamer', 'Reach level 30.', 'level', 30, 80, '★'),
  a('level_45', 'Grand Tamer', 'Reach level 45.', 'level', 45, 120, '★'),
  a('level_60', 'Legend of Wildbond', 'Reach level 60.', 'level', 60, 200, '★'),
  a('steps_2000', 'Wanderer', 'Walk 2,000 steps.', 'steps', 2000, 20, '👣'),
  a('boss_1', 'Giant Slayer', 'Defeat a boss.', 'bosses', 1, 20, '♛'),
  a('boss_3', 'Bossbane', 'Defeat three bosses.', 'bosses', 3, 100, '♛'),
  a('boss_7', 'Crownbreaker', 'Defeat all seven world bosses.', 'bosses', 7, 250, '♛'),
  a('dungeon_1', 'Delver', 'Clear a dungeon.', 'dungeonClears', 1, 30, '⛰'),
  a('dungeon_10', 'Deep Delver', 'Clear dungeons 10 times.', 'dungeonClears', 10, 100, '⛰'),
  a('quests_10', 'Helping Hand', 'Complete 10 quests.', 'quests', 10, 40, '❗'),
  a('friend_1', 'Good Company', 'Make a friend.', 'friends', 1, 10, '♥'),
  a('guild_1', 'Banner Bearer', 'Join or found a guild.', 'guild', 1, 10, '⚑'),
  a('trade_1', 'Fair Deal', 'Complete a trade with another tamer.', 'trades', 1, 15, '⇄'),
  a('enhance_5', 'Smith\'s Friend', 'Enhance a piece of gear to +5.', 'enhance', 5, 40, '⚒'),
  a('summon_10', 'Altar Regular', 'Summon 10 creatures.', 'summons', 10, 20, '🔮'),
];
export const ACHIEVEMENT = Object.fromEntries(ACHIEVEMENTS.map((x) => [x.id, x]));
