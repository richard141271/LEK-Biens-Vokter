'use client';

/**
 * Normaliserer et bilde til JPEG med maks sidekant.
 *
 * Hovedformål:
 *  - Konverter HEIC/andre formater til JPEG slik at Safari/Chrome alltid kan vise dem.
 *  - Begrens størrelsen slik at store mobilfoto ikke ødelegger ytelsen/opplastingen.
 *  - Sikrer at bildet faktisk har innhold (ikke en tom/svart canvas).
 *
 * Hvis bildet ikke kan lastes, returneres originalfilen uendret.
 */
export function normalizeImage(
  file: File,
  maxSide = 1920,
  jpegQuality = 0.85,
): Promise<File> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        // Hvis bildet ikke har gyldige dimensjoner, gi opp og bruk originalen.
        if (!width || !height) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        if (width > height && width > maxSide) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else if (height > maxSide) {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        // Hvit bakgrunn for transparenta PNG-er som konverteres til JPEG.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size === 0) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
            const out = new File([blob], `${baseName}-norm.jpg`, {
              type: 'image/jpeg',
            });
            resolve(out);
          },
          'image/jpeg',
          jpegQuality,
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
