import css from './styles.css';

/** The stylesheet with `:host` rules rewritten for a plain wrapper, so a cloned section renders the same outside the page. */
export function standaloneCss(source: string = css): string {
  return source.replace(/:host\(([^)]*)\)/g, '.snap$1').replace(/:host/g, '.snap');
}

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

/**
 * Renders a section to a 2x PNG with a source line, downloads it and copies it to the clipboard when allowed.
 * Controls (range buttons, the Snapshot button) are left out of the image.
 */
export async function snapshot(
  section: HTMLElement,
  opts: { dark: boolean; filename: string; source: string },
): Promise<void> {
  const width = Math.ceil(section.getBoundingClientRect().width) + 48;
  const height = Math.ceil(section.getBoundingClientRect().height) + 48 + 28;
  const clone = section.cloneNode(true) as HTMLElement;
  for (const el of clone.querySelectorAll('.controls, .tip, button')) el.remove();
  clone.style.margin = '0';

  const wrapper = document.createElement('div');
  wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  wrapper.className = 'snap';
  wrapper.dataset.theme = opts.dark ? 'dark' : 'light';
  wrapper.setAttribute(
    'style',
    `width:${width}px;height:${height}px;padding:24px;background:${opts.dark ? '#0d1217' : '#ffffff'};font-family:${FONT}`,
  );
  const style = document.createElement('style');
  style.textContent = standaloneCss();
  const footer = document.createElement('div');
  footer.className = 'note';
  footer.textContent = opts.source;
  wrapper.append(style, clone, footer);

  const markup = new XMLSerializer().serializeToString(wrapper);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable');
  context.scale(2, 2);
  context.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = opts.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  // Copying is a bonus: the page may lack focus or clipboard permission, and the download already happened.
  await navigator.clipboard?.write?.([new ClipboardItem({ 'image/png': blob })]).catch(() => undefined);
}
