# Wildbond art guide

How the game's painted art is made, where it lives, and every prompt used so far, so new art matches
the old. This file is written by hand; `docs/REFERENCE.md` (generated) lists which creatures still
have no painting.

All art must be **original**. Never ask for, copy or imitate another game's characters, monsters,
logos or exact look.

---

## 1. Who makes what

- The **assistant writes the prompts**. The **owner generates the images** (mostly with Canva's AI
  image generator, which made the earlier creatures, so the same tool and the same style lines keep
  new art consistent) and pastes them into the chat or saves them in `sprite-examples/`.
- The assistant then cuts the image out, converts it to `.webp`, puts it in the right folder, checks
  it in the game, and commits and pushes it.
- `sprite-examples/` is the owner's scratch folder. Never commit it.

## 2. Where art lives

| What | Folder | Size and format | How the game finds it |
|---|---|---|---|
| Creatures | `apps/client/src/art/painted/<speciesId>.webp` | 200×200, feet at y=176, transparent | automatically, by species id (`creatureSvg` / `creatureTexture`) |
| Guild raid bosses | `art/painted/raid_<name>.webp` | same as creatures | the `art` field in `packages/shared/src/data/raids.ts` |
| World bosses | `art/painted/wb_<name>.webp` | same as creatures | `WORLD_BOSSES` in `data/challenges.ts` |
| Heroes (front, back, face) | `art/people/hero-<id>.webp`, `hero-<id>-back.webp`, `hero-<id>-face.webp` | 160×240, feet at y=228 | by hero id; a back painting shows when you turn the hero in the Character panel |
| Villagers and NPCs | `art/people/<letter>.webp` | as heroes | by the NPC's map letter |
| Battle backgrounds | `art/backdrops/<theme>.webp` | full painting, about 2000 px wide | by map theme (meadow, coast, thicket; others fall back to drawn arenas) |
| Guild Farm background | `art/backdrops/farm.webp` | 2000×1125 | `scenes/farm.ts`; the roaming area is set from this painting (`ART.pad`) |
| Drawn fallbacks | `art/*.ts` (creatureArt, beastArt, chibi, heroArt, tiles, isoWorld, itemArt) | code | used when no painting exists |

## 3. Tools (run inside `apps/client`)

```powershell
python -I tools/cutout.py <in.png> <out.webp> [--pale] [--mirror] [--keep-pockets]   # creatures and bosses on a plain white background
python -I tools/herocut.py <in.jpg> <out.png> [--ground=<fraction>] [--rock] [--mirror]  # heroes on a sky background (OpenCV GrabCut)
python tools/heroface.py src/art/people/hero-<id>.webp src/art/people/hero-<id>-face.webp [dx]  # head-and-shoulders portrait
python -I tools/skycut.py <in.jpg> <out.png>      # line-art characters on a painted sky
python -I tools/backdrop.py <in.png> <out.webp>   # small painted scene -> soft, out-of-focus arena backdrop
```

- Use `--pale` for white or very light subjects (ghosts, ice, clouds) so they aren't eaten by the
  background removal. Zephyrax and Fogwhisp needed it.
- Creature paintings face **left** in the files (`--mirror` flips one that faces right). The game
  flips them for the other side of a battle.
- Full backgrounds are saved straight to webp (quality about 84) without cutting:
  `PIL.Image.open(src).convert('RGB').save(out, 'WEBP', quality=84, method=6)`.
- After adding art, check it in the browser, add a patch-note line, commit and push.

## 4. Standard settings for every creature or boss image

- **Square** (1:1), 1024×1024 or larger.
- **Plain flat white background**, no ground, no shadow, no scenery. The cutout tool needs a flat
  background.
- **One creature per image**, full body, nothing cropped, no text or watermark.
- Negative prompt (if the tool has one): `text, watermark, logo, signature, background scenery,
  multiple creatures, cropped, blurry`.

**Creature style line** (end every creature prompt with it; it matches the existing paintings):
```
full body, three-quarter view facing left, painted fantasy MMORPG game creature art, dramatic lighting, plain flat white background, no text
```

**Boss style block** (used for the world bosses; start the prompt with it):
```
Original fantasy creature design, painted digital illustration in a rich anime-game style, dramatic lighting, highly detailed, full body visible from head to tail, three-quarter view facing right, centered with some empty space around it, on a plain flat white background, no ground, no shadow, no text, no logo, no frame.
```

## 5. Prompts used so far

### Guild raid bosses (style line at the end)
- **Solkar the Dawnfang** (light): Colossal radiant lion beast made of living sunlight, golden-white fur with glowing runes, a blazing halo mane like a solar corona, long fangs of light, armored golden plates on shoulders, majestic and terrifying raid boss.
- **Nyxa the Duskmaw** (dark): Colossal shadow wolf-dragon made of night, deep violet and black fur with drifting starlight specks, a wide jagged maw glowing purple, crescent-moon horns, smoky shadow tail, menacing raid boss.
- **Gorrath the Worldforge** (earth): Gigantic stone titan beast like a living mountain, basalt and granite body with glowing orange magma cracks, a huge anvil-shaped head, crystal ore growing from its back, massive heavy legs, ancient and unstoppable raid boss.
- **Cindra the Ember Queen** (fire): Regal fire fox-serpent queen with nine flaming tails, crimson and gold scales, a crown of burning horns, molten lava dripping from her claws, embers swirling around her, elegant and deadly raid boss.
- **Vorthex the Deepmaw** (water): Huge three-headed sea hydra, deep teal and ocean-blue scales, glowing aqua fins, barnacles and coral on its body, water pouring from its jaws, one head regrowing with green glowing flesh, monstrous raid boss.
- **Aeris the Stormcaller** (lightning): Majestic thunderbird creature with huge wings of storm clouds, bright yellow and electric white feathers, lightning arcing between its wingtips, glowing blue eyes, a crest shaped like a lightning bolt, fierce raid boss.

### Creatures added in the southern areas (style line at the end)
- **fogwhisp**: Small floating mist spirit made of soft pale blue fog, round gentle body with two glowing eyes and a wispy trailing tail, tiny droplets orbiting it, faint glow, cute.
- **barnaclaw**: Small sturdy crab creature with a shell covered in barnacles and seaweed, one oversized claw, orange and sea-green colors, curious eyes on stalks, cute.
- **wreckclaw**: Large armored crab beast wearing the wreck of a ship as its shell, broken planks, rusted anchor chains and barnacles, two huge crushing claws, dark teal and rust colors, powerful.
- **kelpmare**: Graceful sea horse-like deer creature with a flowing mane and tail of green kelp, aqua and seafoam body, small coral antlers, water droplets glistening, elegant.
- **shardling**: Small lizard creature made of dark stone with glowing purple crystal spikes along its back, stubby legs, a rocky tail, bright curious eyes, cute.
- **glasshulk**: Massive hulking drake made of obsidian rock and huge glowing purple crystal formations, crystal spikes on shoulders and back, heavy rock tail, strong and imposing.
- **ashmoth**: Moth creature with wide wings of grey ash and glowing ember edges, fuzzy charcoal body, orange glowing eyes, sparks drifting from its wings.
- **frostkit**: Small fluffy ice fox kit with snow-white and pale blue fur, big curled tail with an icy blue tip, frost crystals on its ears, big friendly eyes, cute.
- **glacivix**: Elegant adult ice fox with flowing white and blue fur, several long tails trailing frost mist, a crown of sharp ice crystals, glowing icy eyes, graceful and powerful.
- **hailhorn**: Sturdy mountain ram creature with thick white woolly coat, huge curled horns made of ice, hailstones swirling around it, grey-blue hooves, strong.
- **petalwisp**: Small glowing light spirit shaped like a flower bud, soft pink and gold petals around a shining core, tiny leaf wings, sparkles of light, cute and magical.
- **moonstag**: Majestic stag creature with silver-white glowing fur, huge antlers shaped like crescent moons with tiny stars, a soft moonlight aura, calm and divine.

### World bosses (boss style block at the start)
- **Pyrothrax, the Cinder Titan** (fire): A colossal titan beast made of cooling volcanic rock and living embers: a hulking four-legged body with a hunched, mountain-like back split by glowing lava cracks, a horned skull-like head with a molten jaw dripping fire, thick armored forearms with obsidian claws, smoke and floating sparks rising off its shoulders, a long tail ending in a burning rock club. Colors: charcoal black and deep basalt grey, veins of orange and yellow magma, a white-hot glow in the chest. Feels ancient, furious and enormous.
- **Nethrys, the Abyss Leviathan** (water): A gigantic sea serpent rising out of a swirl of dark water: a long coiled body covered in deep-blue scales with pale bioluminescent spots in rows, a crown of tattered fins and long whisker-like tendrils around a wide, toothy head, glowing teal eyes, finned frills along its neck, water spraying and spiraling around its coils, small glowing lures hanging near the jaw. Colors: midnight navy, deep teal, pearl-white underbelly, cyan glow. Feels vast, cold and mysterious.
- **Zephyrax, the Storm Sovereign** (wind): A regal, enormous storm bird with a body half made of wind: broad sweeping wings whose feather tips dissolve into swirling cloud and air currents, a long elegant neck, a sharp silver beak, a crest of long flowing plumes like a crown, a trailing tail of ribbon-like feathers, small spinning cyclones around its wings, faint lightning glints in its feathers. Colors: pale sky blue, silver-white, soft mint, with darker storm-grey edges so it stands out against white. (Cut out with `--pale`.)
- **Gravemaul, the Stone Colossus** (earth): A towering stone golem-beast the size of a hill: a massive body of stacked mossy boulders and ancient carved stone, huge fists like rock pillars, a small glowing amber core visible in its chest between cracked plates, a head like a weathered stone mask with deep-set glowing eyes, crystals and small trees growing from its shoulders, pebbles and dust falling from its joints. Colors: warm sandstone, grey granite, moss green, amber glow.

### Hero back views
Upload the hero's **front painting as the reference image** (image-to-image or character reference), then:
```
Back view of the same character from the reference image, seen from directly behind, full body from head to feet, standing upright in a relaxed version of the reference pose, same outfit, colours, hair and weapon, same painted anime fantasy game art style and lighting as the reference, the character's face not visible, plain white background, no shadow on the ground, no text, centred, the whole figure in frame, tall portrait image.
```
plus one line per hero:
- **Kael** (Vanguard): silver-white spiky hair, long red coat with gold sun trim, black armoured boots, big golden sun sword held at his side pointing down, red cape tails.
- **Brynn** (Vanguard): long crimson hair with a winged golden helmet, white-and-gold valkyrie armour, phoenix-feather cape in red and orange, round winged shield on her back, golden spear held upright.
- **Lyra** (Mystic): long teal hair in a loose braid, flowing blue-and-white priestess robes with wide sleeves, water ribbons swirling, crystal staff held upright, sandals.
- **Elio** (Mystic): short pale-blond hair and pointed elf ears, green leaf-covered hooded cloak, brown leather belt and boots, tall wooden staff with budding leaves.
- **Rin** (Striker): dark spiky hair, black ninja outfit, long red scarf trailing over one shoulder, two violet glowing daggers held low, black wrapped boots.
- **Jax** (Striker): short black spiky hair with a white headband whose tails hang down, sleeveless blue vest, bandaged forearms and fists with small blue lightning sparks, dark baggy trousers and boots.
- **Sora** (Beastcaller): long dark navy hair in a high ponytail, dark purple star-patterned armour with small glowing stars, long lance held upright, armoured boots.
- **Mei** (Beastcaller): orange-red hair in a bun under a brown cap with goggles, brown leather jacket with straps and pouches, crystal blaster slung on her back, brown boots.

Pick results seen from straight behind with the feet in frame.

### Guild Farm background
```
Painted digital illustration of a cozy fantasy guild farm seen from a high three-quarter top-down angle, in a rich anime-game style matching a warm storybook village. A large empty oval paddock of trampled light-brown earth with scattered straw fills the center and lower-middle of the picture, enclosed by a rustic wooden rail fence with an open gate at the front, where a dirt path leads down to the bottom edge. Behind the paddock, at the top center: a red wooden barn with white trim and a hay loft, a tall metal grain silo beside it, a stack of hay bales, a wooden water trough and a feed trough against the fence. A soft treeline and rolling green hills along the top edge. Lush green meadow with small wildflowers around the paddock, kept simple and open on the far left and far right sides. Warm late-afternoon sunlight, soft shadows, gentle and inviting. No people, no animals, no creatures, no text, no signs with writing, no UI, no frame. Wide 16:9 landscape.
```
Keep the paddock's middle empty (creatures walk there); the side panels cover the far left and right.
The painting that came back has a timber barn with a stone silo tower. If the farm painting is
replaced, re-measure the paddock (`ART.pad`) and the trough and gate spots (`this.spots`) in
`scenes/farm.ts`.

### Writing a new prompt
1. Start from the matching template above (creature style line, boss style block, back-view block,
   or a 16:9 scene for backgrounds).
2. Describe body shape, materials, colours, one or two signature details, and the mood.
3. For pale subjects, ask for darker edges so they stand out against white.
4. For backgrounds, say where the empty space must be (for creatures or panels) and ask for no
   people, animals or text.
