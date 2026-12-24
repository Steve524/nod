# Assets

GPT-6.3 Astra (`gpt-6.3-astra`, high reasoning) makes the pictures with its native image generation tool. The agent running this skill writes the briefs, checks the files and builds the model.

## Call Astra

- **T3 Code:** `delegate_task` with `target: { providerInstanceId: "codex", model: "gpt-6.3-astra", options: { reasoningEffort: "high" } }`, `role: "design"` and `mode: "async"`. Check the ids with `orchestrator_capabilities`.
- **Already Astra in Codex:** call `image_gen` directly.
- **Elsewhere:** start Codex with that model. If it can't be reached, tell the owner and let them choose another.

Start a new task for every job and put the whole brief in it. A follow-up sent to a finished task came back as a summary of the request with no pictures made.

## Brief

Open with "Generate N images now with your native image generation tool. The job is done only when all N files exist on disk." Then give:

- absolute paths of the reference pictures, and what each one is for;
- what must stay the same, then what to change;
- an absolute output path and size for each file, in the run folder;
- up to 4 attempts per picture, keeping the best;
- images only: no repository edits and no uploads;
- a report with each path, its size, the measured alignment and anything still wrong.

Run independent jobs in parallel. Make pictures that build on each other in one job, in order.

## Pictures

| Picture               | Rules                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Turnaround            | Front, side and back at one scale and eye level, neutral, even light, plain gray background, no text                                        |
| Finished picture      | The same design, lit as it should look in the app, on `#17171a`                                                                             |
| Base (painted only)   | Straight front with everything that covers the surface removed, such as hair, hat or glasses. Flat light, because the renderer adds shadows |
| Expressions (painted) | One picture per mood, each an edit of the base on the same canvas: eyes closed, happy, thinking                                             |
| Materials (painted)   | Hair, fur, fabric or metal as a flat tile with no baked shadow. Cutouts such as lace, and the iris, on true transparency                    |

## Check every file

- It exists at the path, at the size asked for.
- Transparency is real: read the alpha values, since a painted checkerboard looks the same.
- Expressions line up with the base within 3 px at the eyes, nose, mouth and chin.
- The character is still the one that was approved, and the views agree. A generated 3/4 view often turns the face and leaves the hair, so model from the front, side and back.
