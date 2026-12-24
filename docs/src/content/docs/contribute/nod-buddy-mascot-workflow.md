---
title: Create 3D mascots
description: How Nod Buddy is built from approved art into a live 3D avatar, and how to change her or add another mascot.
sidebar:
  order: 20
---

Nod Buddy is a 3D model, drawn live by the same renderer as the paper avatars. She blinks, follows the pointer and reacts to work with the same motion code. This page explains how she is made, so you can change her or add another mascot.

Most new characters should be folded from paper instead: add their points to `src/web/lib/clay/models.js`. Use this workflow only for a character that needs a painted face or hair.

## What ships

| File                          | What it holds                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `src/web/lib/clay/buddy.bin`  | The model: head, hair, headband and bows, with soft shading saved in each corner |
| `src/web/lib/clay/buddy.webp` | One picture with the face, its expressions, iris, hair strands and lace          |
| `src/web/lib/clay/buddy.js`   | How she is drawn: skin, hair, satin, lace and moving eyes                        |

The app downloads the model and picture the first time it draws her. Her hair tips take the avatar's color.

## Make or change a mascot

1. Approve the look first. Make a concept with front, side and back views and one finished picture.
2. Make the separate pictures the model needs: the front, the bald face with open, closed and happy eyes and a thinking look, hair strands, lace and an iris.
3. Build the model. The scripts in `.agents/skills/create-nod-mascot/scripts` read the face shape from the pictures, then build the head, hair and accessories in Blender.
4. Compare it with the approved front, at every size the app uses, on dark and light backgrounds.
5. Check that she moves in every state, and measure her frame time next to a paper avatar.

The `create-nod-mascot` skill has the exact commands and file names. The `clay-avatars` skill has the speed limits every avatar must keep.

Keep the art, renders and Blender file outside the repository. Commit only the files in the table, the code that uses them and the docs.
