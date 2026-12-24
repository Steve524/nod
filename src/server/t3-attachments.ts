import { basename } from 'node:path';
import { z } from 'zod';
import type { DiscoveredTool } from '../ports/discovered.ts';
import {
  hasWorkspaceFiles,
  workspaceFileInput,
  workspaceFileReference,
  type WorkspaceFileReference,
} from './integration-files.ts';

const prepareTool = 't3_attachment_prepare_upload';
const uploadTools = new Set([prepareTool, 't3_attachment_discard']);
const imageBytes = 10 * 1024 * 1024;
const attachmentBytes = 50 * 1024 * 1024;

const guidance =
  'Attach files from your workspace, such as a picture the owner sent, as {workspaceFile, mimeType, name?}; Nod uploads them. Pictures: PNG, JPEG, GIF or WebP up to 10 MB each. Other files: up to 50 MB each. T3 Code delivers files only to threads on the machine this connection belongs to. For a thread on a linked machine, use the T3 Code connection for that machine and leave out environmentId.';

const preparedUpload = z.object({
  attachmentId: z.string().min(1).max(256),
  relativeUrl: z
    .string()
    .max(4096)
    .regex(/^\/api\/attachments\/upload\/(?!\.{1,2}$)[\w.-]+$/),
});

type Schema = Record<string, unknown>;

const object = (value: unknown): Schema | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Schema) : undefined;

const attachmentsSchema = (tool: DiscoveredTool) =>
  object(object(object(tool.inputSchema)?.properties)?.attachments);

export function withWorkspaceAttachments(tools: DiscoveredTool[]): DiscoveredTool[] {
  if (!tools.some((tool) => tool.name === prepareTool)) return tools;
  const { $schema: _schema, ...file } = z.toJSONSchema(workspaceFileInput);
  return tools
    .filter((tool) => !uploadTools.has(tool.name))
    .map((tool) => {
      const attachments = attachmentsSchema(tool);
      if (!attachments?.items) return tool;
      const schema = tool.inputSchema as Schema;
      return {
        ...tool,
        inputSchema: {
          ...schema,
          properties: {
            ...(schema.properties as Schema),
            attachments: {
              ...attachments,
              description: guidance,
              items: { anyOf: [file, attachments.items] },
            },
          },
        },
      };
    });
}

export function checkWorkspaceAttachments(
  tool: DiscoveredTool | undefined,
  input: Record<string, unknown>,
) {
  const { attachments: _attachments, ...rest } = input;
  const options = tool && object(attachmentsSchema(tool)?.items)?.anyOf;
  const accepted =
    Array.isArray(options) &&
    options.some((option) => object(object(option)?.properties)?.workspaceFile);
  if (!accepted || !Array.isArray(input.attachments) || hasWorkspaceFiles(rest))
    throw new Error('This MCP tool does not accept workspace files, so nothing was sent.');
  if (input.environmentId !== undefined)
    throw new Error(
      'T3 Code cannot pass files on to a linked machine, so nothing was sent. Use the T3 Code connection for the machine that has the thread, and leave out environmentId. If that machine has no connection, the owner can add its own T3 Code MCP address in Apps.',
    );
}

function imageType(bytes: Uint8Array) {
  const start = Buffer.from(bytes.subarray(0, 12)).toString('latin1');
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (/^GIF8[79]a/.test(start)) return 'image/gif';
  if (/^RIFF[^]{4}WEBP/.test(start)) return 'image/webp';
  return undefined;
}

export function attachmentFile(input: WorkspaceFileReference, bytes: Uint8Array) {
  const name = input.name ?? basename(input.workspaceFile);
  const image = imageType(bytes);
  if (!image && input.mimeType.toLowerCase().startsWith('image/'))
    throw new Error(
      `${name} is not a PNG, JPEG, GIF or WebP picture, so T3 Code cannot show it. Convert it first. Nothing was sent.`,
    );
  const limit = image ? imageBytes : attachmentBytes;
  if (bytes.byteLength > limit)
    throw new Error(
      `${name} is ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB. T3 Code accepts ${image ? 'pictures' : 'files'} up to ${limit / 1024 / 1024} MB. Nothing was sent.`,
    );
  return {
    type: image ? ('image' as const) : ('file' as const),
    name,
    mimeType: image ?? input.mimeType,
    sizeBytes: bytes.byteLength,
  };
}

export const withoutUploadUrls = (text: string) =>
  text.replace(/\/api\/attachments\/upload\/[\w.%-]+/g, '[upload link]');

function preparedFrom(result: unknown) {
  const content = (result as { content?: unknown } | null)?.content;
  for (const block of Array.isArray(content) ? content : []) {
    try {
      const parsed = preparedUpload.safeParse(JSON.parse(String(block?.text)));
      if (parsed.success) return parsed.data;
    } catch {}
  }
  throw new Error('T3 Code returned no usable upload address.');
}

export async function uploadAttachments(
  input: Record<string, unknown>,
  options: {
    read: (input: WorkspaceFileReference) => Promise<Uint8Array>;
    call: (tool: string, input: Record<string, unknown>) => Promise<unknown>;
    upload: (path: string, mimeType: string, bytes: Uint8Array) => Promise<void>;
    secret: (value: string) => void;
  },
) {
  const attachments = [];
  for (const item of input.attachments as unknown[]) {
    if (!hasWorkspaceFiles(item)) {
      attachments.push(item);
      continue;
    }
    const reference = workspaceFileReference.parse(item);
    const bytes = await options.read(reference);
    const upload = attachmentFile(reference, bytes);
    const { attachmentId, relativeUrl } = preparedFrom(await options.call(prepareTool, { upload }));
    options.secret(relativeUrl.slice(relativeUrl.lastIndexOf('/') + 1));
    await options.upload(relativeUrl, upload.mimeType, bytes);
    attachments.push({ id: attachmentId, ...upload });
  }
  return { ...input, attachments };
}
