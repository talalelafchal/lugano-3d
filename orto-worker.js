// Decodifica un'ortofoto fuori dal thread principale e la restituisce a strisce, con tutti i livelli mipmap.
onmessage = async ({ data: { id, url, taglio } }) => {
  try {
    const r = await fetch(url); if (!r.ok) throw Error(r.status);
    let img = await createImageBitmap(await r.blob()); if (taglio) { const m = img.width / 2; img = await createImageBitmap(img, taglio[0] * m, taglio[1] * m, m, m); }
    let n = img.width, liv = 0; const lato = n;
    while (n >= 1) {
      const c = new OffscreenCanvas(n, n), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, n, n); img.close?.();
      for (let y = 0, h = Math.min(n, Math.max(1, Math.floor(1048576 / n / 1))); y < n; y += h) { const k = Math.min(h, n - y), d = x.getImageData(0, y, n, k).data; postMessage({ id, lato, liv, y, n, h: k, d }, [d.buffer]); }
      img = c; n >>= 1; liv++;
    }
    postMessage({ id, fine: true });
  } catch (e) { postMessage({ id, errore: String(e) }); }
};
