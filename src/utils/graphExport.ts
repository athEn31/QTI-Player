export function download(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function exportGraph(svg: SVGSVGElement, format: string, width: number, white: boolean) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const height = Math.round((width * svg.viewBox.baseVal.height) / svg.viewBox.baseVal.width);
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  copy.querySelectorAll('[data-object]').forEach((node) => node.removeAttribute('data-object'));
  if (!white) copy.querySelector('[data-paper]')?.remove();
  const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' });
  if (format === 'SVG') return download(blob, 'graph.svg');
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error();
    ctx.drawImage(image, 0, 0);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (!png) throw Error();
    download(png, 'graph.png');
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
