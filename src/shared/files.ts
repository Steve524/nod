import { blood } from './blood.ts';

export const fileBytes = 90 * 1024 * 1024;

export function fileName(name: string) {
  return blood.text('text_file_name', name);
}

export function fileMimeType(name: string) {
  return blood.text('text_file_mime', name);
}
