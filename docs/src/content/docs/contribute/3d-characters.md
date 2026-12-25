---
title: Create 3D characters
description: How to add a new 3D avatar character to Nod, from the first idea to a pull request.
sidebar:
  order: 20
---

Every Nod avatar is a live 3D model. They all share one set of motions, so a new character can blink, look at the pointer and react to work as soon as it has a shape and a face. It can be a person, an animal, a robot or an object.

## Pick a kind

| Kind        | Looks like                              | Made from                                        | Example            |
| ----------- | --------------------------------------- | ------------------------------------------------ | ------------------ |
| **Folded**  | Folded card with flat sides             | A list of points in `src/web/lib/clay/models.js` | Fox, Frog          |
| **Painted** | A detailed model with a painted surface | A 3D file, a picture and its own drawing code    | Nod Buddy, Phantom |

Choose folded when you can. It is lighter, and its eyes, moods and colors already work.

## Make a character

1. **Describe it.** Gather reference pictures. Decide what must still be recognizable at 28 pixels, and which part takes the avatar's color.
2. **Draw it first.** Make front, side and back views and one finished picture. Get the look approved before building.
3. **Build it.** Add the points for a folded character, or build the model for a painted one.
4. **Look at it** from every angle, in every mood, size and color.
5. **Watch it move** in every state, because an expression that suits one character can look odd on another.
6. **Measure it** next to an existing character, with and without a graphics card, and on a Mac when drawing code changed.

The `create-nod-character` skill in `.agents/skills` walks a coding agent through these steps. It uses GPT-6.3 Astra to make the pictures, and has a preview script for steps 4 to 6. The `clay-avatars` skill has the speed limits every avatar must keep.

## How Nod Buddy is stored

| File in `src/web/lib/clay` | What it holds                                                             |
| -------------------------- | ------------------------------------------------------------------------- |
| `buddy.bin`                | Her head, hair, headband and bows, with soft shading saved in the model   |
| `buddy.webp`               | One picture with her face, expressions, iris, hair strands and lace       |
| `buddy.js`                 | How she is drawn: skin, hair, satin, lace, moving eyes and raised eyebrow |

Phantom is stored the same way in `phantom.bin`, `phantom.webp` and `phantom.js`.

The app downloads a painted character's files the first time it draws that character. If they fail to load, the Drop character appears instead.

Keep art, renders and Blender files outside the repository. Commit the files the app needs, the scripts that build them and the docs.
