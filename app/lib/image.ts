export async function fileToResizedDataUrl(
  file: File,
  options: { maxSize?: number; quality?: number; maxBytes?: number } = {}
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large (max 15MB)');
  }
  const maxSize = options.maxSize ?? 640;
  const quality = options.quality ?? 0.82;
  const maxBytes = options.maxBytes ?? 900_000;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not read this image'));
      image.src = objectUrl;
    });

    let scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    let currentQuality = quality;
    let dataUrl = '';
    for (let attempt = 0; attempt < 45; attempt += 1) {
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not process image on this device');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
      if (dataUrl.length <= maxBytes) break;
      if (currentQuality > 0.45) {
        currentQuality = Math.max(0.4, currentQuality - 0.08);
      } else {
        scale = Math.max(0.2, scale * 0.82);
        currentQuality = 0.75;
      }
    }
    if (dataUrl.length > maxBytes) {
      throw new Error('Could not compress image enough; try a smaller photo');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
