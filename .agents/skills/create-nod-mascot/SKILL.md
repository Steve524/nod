---
name: create-nod-mascot
description: Create or change a textured 3D mascot head for Nod, such as Nod Buddy. Use to restyle Nod Buddy, change her hair, face, lace or bows, or add another character that can't be folded from paper.
---

# Create a Nod mascot

A mascot is a real 3D model that the avatar renderer draws live. It is never a sprite sheet. A simple character belongs in `src/web/lib/clay/models.js` as folded paper; use this skill only for a textured head like Nod Buddy. Load the `clay-avatars` skill too, for the rendering rules and budgets.

Keep the art, the build folder, renders and videos outside the repository. Commit only `buddy.bin`, `buddy.webp`, the rendering code, docs and this skill.

## Workflow

1. **Concept.** Generate a turnaround (front, side, back) and one finished picture. Get the owner's approval before modelling.
2. **Parts.** Generate these into `parts/`: `front.png`, `face-open.png`, `face-closed.png`, `face-wink.png` and `face-think.png` (the bald head on the same canvas as the front, aligned within a few pixels; the wink closes the eye on the left of the picture and becomes both happy eyes, and only the brows of the thinking face are used, with the one on the left raised), `hair-strands.png`, and `lace-fan.png`, `lace-trim.png` and `iris.png` with real transparency.
3. **Build.** Work in a `build/` folder beside `parts/`, with a Python 3.12 environment holding `mediapipe`, `opencv-python-headless`, `scipy` and `pillow`. Put MediaPipe's `face_landmarker.task` and `canonical_face_model.obj` in `build/mp/`. Then run, from `build/`:
   - `landmarks.py` reads the 3D face shape from the face pictures.
   - `prepare.py` writes `atlas.png` and `face.json`. Its `params` hold the hair, bangs, headband and bow settings.
   - `blender -b --factory-startup --python model.py -- face.json .` writes `buddy.bin` and an editable `nod-buddy.blend`.
4. **Install.** Copy `buddy.bin` into `src/web/lib/clay/`, and save `atlas.png` there as `buddy.webp` (quality 88, exact transparent pixels).
5. **Look.** Render with the app's own `draw()` at 720 px beside `front.png`, then at 28, 38, 60, 84 and 136 px on dark and light backgrounds. Check the side and back by turning the pose.
6. **Move.** Check every state in `rig.js`, a poke, the pointer follow, and every colour.
7. **Measure.** Compare the frame time with a paper character, on the GPU and on the software renderer.
8. **Check.** Run `pnpm run typecheck`, `pnpm run check:ui`, `pnpm run lint`, the web build, and the docs build when docs changed. Open the avatar editor at desktop and phone width.

A new character id goes in `src/shared/clay-avatar.ts`, outside `foldedCharacters`: that list's length decides which character an old avatar turns into.
