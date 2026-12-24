---
name: thread-image
description: Recover the exact image a Claude agent opened in a T3 Code thread. Use when a thread read returns only an image's type, size and dimensions, or when the file it opened has since been overwritten or deleted, on this machine or a linked one.
---

# Thread image

T3 Code drops the bytes of an image Claude opens from disk and keeps only `sizeBytes`, expecting the file to still be there. Claude's own session log on the machine that ran the thread keeps the original bytes. This recovers them from there.

It covers images returned by a Claude tool call. For another provider's thread or an image the user attached to a message, say this route does not cover it.

The image, the log around it and the upload URL are private. Pass the image only between the user's own machines, and keep all three out of Git, pull requests and replies beyond what the user asked for.

## 1. Identify the image

Read the thread with `t3_thread_read`, `view: "activity"`, and its `environmentId` when it is on a linked machine. Find the tool result and note:

- the tool ID, the `toolu_…` at the end of `itemId`;
- `media_type`, `sizeBytes` and `dimensions` from its output. Use the `sizeBytes` beside `media_type`, not `originalSize`, which is the file on disk before Claude resized it;
- the thread's `projectId`.

Several renders can share one path. Match the user's description to one tool ID before going on.

## 2. Extract it where the thread ran

Save this outside any repository as `extract.mjs`:

```js
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const [toolId, expectedSize, output] = process.argv.slice(2);
const root = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
const sizes = [];

function imagesIn(line) {
  try {
    return [JSON.parse(line).message?.content]
      .flat()
      .filter((block) => block?.type === 'tool_result' && block.tool_use_id === toolId)
      .flatMap((block) => block.content)
      .filter((part) => part?.type === 'image' && part.source?.type === 'base64')
      .map((part) => Buffer.from(part.source.data, 'base64'));
  } catch {
    return [];
  }
}

for (const name of readdirSync(root, { recursive: true })) {
  if (!name.endsWith('.jsonl')) continue;
  const log = readFileSync(join(root, name));
  if (!log.includes(toolId)) continue;
  for (const line of log.toString().split('\n')) {
    if (!line.includes(toolId)) continue;
    for (const image of imagesIn(line)) {
      sizes.push(image.length);
      if (image.length !== Number(expectedSize)) continue;
      writeFileSync(output, image, { flag: 'wx' });
      console.log(image.length, createHash('sha256').update(image).digest('hex'));
      process.exit();
    }
  }
}
throw new Error(`No match. Sizes found: ${sizes}`);
```

```bash
node extract.mjs <toolId> <sizeBytes> <output file>
```

It prints the size and SHA-256, and fails when no image has the expected size. If it finds nothing, check whether that Claude provider uses another config folder and set `CLAUDE_CONFIG_DIR`.

When the thread ran on this machine, run it here and go to step 4.

## 3. Bring it over from a linked machine

1. Here, call `t3_attachment_prepare_upload` with the exact `sizeBytes` and media type. Keep the `attachmentId`. The address accepts one file of that exact size for 10 minutes and can't read anything back, so prepare it right before delegating and give it only to that child.
2. Build an upload address the other machine can reach. When `uploadUrl` points to `127.0.0.1`, join this machine's private network address for T3 Code (`tailscale serve status` shows it) and the returned `relativeUrl`.
3. Use `delegate_task` with the source machine's `environmentId` and the source thread's `projectId`; without the project it can fail to find a matching repository. The child has none of this context, so put all of it in the task: the script, the tool ID, the size, the upload address, and these instructions:
   - work in a new temporary folder and change nothing else;
   - upload only after the script succeeds, with `curl -sS --fail-with-body -w "%{http_code}" -H "Content-Type: <media type>" --data-binary "@<file>" "<upload address>"`;
   - report the size, SHA-256 and HTTP status, never the log's contents or the image as text.

## 4. Check and return it

An upload lands in `~/.t3/userdata/attachments/<attachmentId>.<extension>` and is temporary. Copy it to where the user wants it, or to a temporary folder.

The image is recovered when its SHA-256 equals the one the script printed, its size and dimensions equal the thread's record, and you have opened it and it shows what the user described. Then embed it in your reply by absolute path.

If the log is gone, say the exact image could not be recovered. The file now at the original path may be a later render, so offer it only labelled as that.
