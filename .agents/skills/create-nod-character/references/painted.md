# Painted characters

Nod Buddy is the working example. Read her files before writing new ones:

| File                                         | Role                                                             |
| -------------------------------------------- | ---------------------------------------------------------------- |
| `scripts/nod-buddy/landmarks.py`             | Reads the 3D shape of a human face from the pictures             |
| `scripts/nod-buddy/prepare.py`               | Lines up the pictures, packs the atlas, holds the shape settings |
| `scripts/nod-buddy/model.py`                 | Builds the mesh in Blender and writes `buddy.bin`                |
| `src/web/lib/clay/buddy.js`                  | Her shader, and the upload that reads `buddy.bin`                |
| `loadPainted` and `drawPainted` in `clay.js` | Loading on first use, the draw order and the fallback            |

## Build

The scripts run from `<run folder>/build`, beside `<run folder>/parts`. They need Python 3.12 with `mediapipe`, `opencv-python-headless`, `scipy` and `pillow`, Blender, and MediaPipe's `face_landmarker.task` and `canonical_face_model.obj` in `build/mp`.

```sh
python landmarks.py
python prepare.py
blender -b --factory-startup --python model.py -- face.json .
```

`prepare.py` writes `buddy.webp` and `model.py` writes `buddy.bin`. Copy both into `src/web/lib/clay`. The picture keeps the colors under its transparent pixels, because the shader reads the whites of the eyes there.

Copy the scripts to the run folder and change them there. Reuse by shape:

- **Human face:** `landmarks.py` and the head in `model.py` work as they are. Replace the hair and accessories.
- **Armor or other hard shapes:** `scripts/phantom/build.py` traces each plate from aligned layers of the approved picture and builds it as its own beveled slab over a recessed core. It reads `head`, `wisps`, `face-glow`, `back` and `reference` PNGs from `<run folder>/layers`, needs no Blender, and writes both files with `python build.py`.
- **Anything else:** face landmarks only find human faces. Measure the front and side pictures, build the body from your own grids, and project the front picture onto it. Keep `Mesh`, `grid_faces`, the ambient occlusion and the export.

Save the final scripts in `scripts/<id>/` so the character can be edited later, and check that they rebuild the shipped model byte for byte.

## Wire it in

Add the character to the `PAINTED` table in `clay.js`, which maps an id to its files, shader and uniforms. All painted characters share one loader and one draw path. Each character's shader, model and picture stay behind `import()` and `fetch`, and a failed load falls back to a folded character.

## What Nod Buddy taught

- **Paint expressions; don't bend them.** Warping closed eyes into a smile twisted the lash ends. A painted happy eye fixed it. Warping works for an eyelid sliding partway down.
- **Paint out the irises** and draw them in the shader, so the eyes can move.
- **Change only what the mood needs.** Thinking uses only the brows of its picture, so her mouth stays her own.
- **Mirror with the gaze.** The raised brow and squint sit on the side she looks toward.
- **Check what covers the face.** Bangs hid the raised brow until it was drawn over them.
- **Give layers clear depth.** Hair locks at nearly the same height flicker into notches. Tuck their edges inward.
- **Dark parts vanish on the dark theme.** Lighten them and add a rim light.
- **Bake soft shading** into the vertices, draw front pieces first, and skip the lamp pass at small sizes. These cut the most time on computers without a GPU.
- **Don't project a lit painting onto one skin.** Phantom looked flat until its painted light was removed, its plates became separate parts and the shader lit them.
- **Hold numbers in the model file or uniforms,** as the `clay-avatars` rules require.
