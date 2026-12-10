const AVATAR_SIZE = 160;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

// Memperkecil foto menjadi persegi 160px agar ringan disimpan di browser.
export function resizeAvatar(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar (JPG, PNG, atau WebP).'));
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      reject(new Error('Ukuran foto maksimal 5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Foto tidak dapat dibaca.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('File gambar tidak valid.'));
      image.onload = () => {
        const side = Math.min(image.width, image.height);
        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_SIZE;
        canvas.height = AVATAR_SIZE;
        const context = canvas.getContext('2d');
        const startX = (image.width - side) / 2;
        const startY = (image.height - side) / 2;
        context.drawImage(
          image,
          startX,
          startY,
          side,
          side,
          0,
          0,
          AVATAR_SIZE,
          AVATAR_SIZE,
        );
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
