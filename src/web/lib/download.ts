import { apiResponse, errorMessage, responseError } from './api';
import { toast } from './bots';
import { homeScreenApp } from './home-screen';

export function startDownload(href: string, name = '') {
  const link = Object.assign(document.createElement('a'), { href, download: name });
  document.body.append(link);
  link.click();
  link.remove();
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  startDownload(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const responseName = (response: Response) =>
  /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1];

export async function downloadExport(path: string, fallbackName: string) {
  const response = await apiResponse(path, { cache: 'no-store' });
  if (!response.ok) throw await responseError(response);
  downloadBlob(await response.blob(), responseName(response) ?? fallbackName);
}

let waiting: { href: string; file: File } | undefined;

async function shareDownload(href: string, name: string) {
  try {
    if (!navigator.share) {
      toast('Open Nod over HTTPS to save files on this device.');
      return;
    }
    if (waiting?.href !== href) {
      const response = await fetch(href);
      if (!response.ok) throw await responseError(response);
      const blob = await response.blob();
      const file = new File([blob], name || responseName(response) || 'download', {
        type: blob.type,
      });
      waiting = { href, file };
    }
    await navigator.share({ files: [waiting.file] });
    waiting = undefined;
  } catch (cause) {
    const reason = cause instanceof DOMException ? cause.name : '';
    if (reason === 'NotAllowedError') toast('The file is ready. Tap download again to save it.');
    else {
      waiting = undefined;
      if (reason !== 'AbortError' && reason !== 'InvalidStateError') toast(errorMessage(cause));
    }
  }
}

export function shareDownloadsFromHomeScreen() {
  if (!homeScreenApp()) return;
  document.addEventListener('click', (event) => {
    const link =
      event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[download]');
    if (!link || event.defaultPrevented) return;
    event.preventDefault();
    void shareDownload(link.href, link.download);
  });
}
