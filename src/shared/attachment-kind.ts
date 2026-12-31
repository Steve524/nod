import { bloodAttachmentKind } from './validator-blood.ts';

export type AttachmentKind =
  | 'image'
  | 'sticker'
  | 'audio'
  | 'video'
  | 'pdf'
  | 'markdown'
  | 'html'
  | 'csv'
  | 'spreadsheet'
  | 'document'
  | 'presentation'
  | 'archive'
  | 'n8n-workflow'
  | 'text';

export function attachmentKind(mimeType: string, name = ''): AttachmentKind | null {
  return bloodAttachmentKind(mimeType, name) as AttachmentKind | null;
}

export const artifactTypes = ['docs', 'slides', 'data', 'images', 'files'] as const;
export type ArtifactType = (typeof artifactTypes)[number];
export const artifactSorts = ['newest', 'oldest', 'title'] as const;
export type ArtifactSort = (typeof artifactSorts)[number];

export function artifactType(mimeType: string, name = ''): ArtifactType | null {
  const type = mimeType.split(';', 1)[0].trim().toLowerCase();
  if (type === 'text/vcard' || /\.vcf$/i.test(name) || /^location\.json$/i.test(name)) return null;
  const kind = attachmentKind(mimeType, name);
  if (kind === 'image' || kind === 'sticker') return 'images';
  if (kind === 'presentation') return 'slides';
  if (kind === 'csv' || kind === 'spreadsheet') return 'data';
  if (kind && ['html', 'pdf', 'markdown', 'document', 'text'].includes(kind)) return 'docs';
  return 'files';
}
