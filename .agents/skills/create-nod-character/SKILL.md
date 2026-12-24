---
name: create-nod-character
description: Create a 3D character of any kind for Nod's avatars (person, animal, creature, robot, object), or change an existing one such as Nod Buddy. Use when someone wants a new Nod character, mascot or 3D avatar, or a different look, expression or motion for one.
---

# Create a Nod character

A Nod character is a live 3D model. The avatar renderer in `src/web/lib/clay` draws it and gives it one shared **rig**: blinking, glancing, pointer follow, poke, and a pose for every state. A new character brings a shape and a face, and reads the rig's pose.

Load the `clay-avatars` skill first (`.claude/skills/clay-avatars/SKILL.md`). It holds the renderer's rules and speed budgets.

Keep art, build folders, renders and videos in a run folder outside the repository.

## 1. Brief

Collect the owner's reference pictures and settle these with them:

- **Identity:** the three to five cues that must survive at 28 px, such as a silhouette, a color or one accessory.
- **Parts:** head only, or a body too, and what is left out.
- **Color:** which part takes the avatar's color swatch.
- **Kind:** folded or painted.

| Kind        | Choose it when                                                         | Cost                                                         |
| ----------- | ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| **Folded**  | Flat facets and plain colors carry the identity. Prefer it.            | A list of points. Eyes, moods, colors and shadows come free. |
| **Painted** | The identity needs a painted face, hair, fur, fabric or other texture. | A model file, a picture, its own shader and more upkeep.     |

Done when every line has an answer the owner gave or accepted.

## 2. Concept

Have the art made as [assets](references/assets.md) describes: a turnaround with front, side and back at one scale, and one finished picture. Shrink the finished picture, cropped to the character, to 28 and 38 px on dark and light.

Done when the owner approves the look. Stop and wait for that.

## 3. Build

- **Folded:** add the points to `MODELS` in `models.js` with the helpers in `mesh.js`. Copy the structure of the nearest existing character. Hanging parts get `sway`.
- **Painted:** follow [painted characters](references/painted.md).

Then add the id to `CHARACTERS` in `catalog.js` and to `clayCharacters` in `src/shared/clay-avatar.ts`, **outside `foldedCharacters`**, even for a folded character: that list's length decides which character an old saved avatar turns into. Pick an id that is not in `formerCharacters` or `formerLookalikes` there, since old avatars saved under a reused name would change.

Done when `preview.mjs sheet` below draws it without an error.

## 4. Look

Run from the repository root. Set `CHROME` when Chrome is somewhere unusual.

```sh
node .agents/skills/create-nod-character/scripts/preview.mjs sheet <id> --out <run folder>
```

The sheet uses the app's own `draw()` and shows every angle, mood, size and color. Compare it with the approved picture, name the biggest difference, fix that, and render again. Zoom in on the eyes, because small faults there look wrong first.

Done when no cell has a hole, a stray edge, a clipped part or an unintended expression, and the identity cues read at 28 px on both backgrounds. Show the owner the sheet and take their changes one at a time.

## 5. Move

```sh
node .agents/skills/create-nod-character/scripts/preview.mjs film <id> --out <run folder>
```

This saves 30 frames a second of every state beside the frog. Turn them into a video with ffmpeg and show the owner.

The rig was made for dot eyes, so judge each state on this character. A pose that charms on a frog can look wrong on a realistic face: the frog's thinking `>` eye became a droopy lid on Nod Buddy, who raises a brow instead. Change how the character reads the pose, and leave `rig.js` alone.

Done when the owner accepts every state.

## 6. Measure

```sh
node .agents/skills/create-nod-character/scripts/preview.mjs speed <id>
node .agents/skills/create-nod-character/scripts/preview.mjs speed <id> --software
```

Compare with the frog in the same run, since the numbers depend on the machine. Run `sheet` and `speed` on a Mac too when a shader changed: Metal is where shader crashes show up.

Done when the GPU numbers fit the `clay-avatars` budget, and any software number well above the frog's is explained in the pull request.

## 7. Ship

1. Open the real avatar editor at desktop and phone width. Pick the character, change its color and save. For a painted character, also block its model file and check that a folded character appears instead.
2. Update `docs/src/content/docs/use/bots.md`, and `contribute/3d-characters.md` when the process changed.
3. Run `pnpm run typecheck`, `pnpm run lint`, `pnpm run check:ui`, `pnpm exec vite build`, and the docs build. The web build fails when the chat download grows past its limit, so a painted character's code loads on demand.
4. Report what was not checked.
