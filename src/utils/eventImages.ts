// 予定の添付画像（Firebase Storage の users/{uid}/event-images/ に保存。予定データには参照だけ持つ）
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { auth, app } from './firebase';
import type { EventImage } from '../types';

const MAX_IMAGE_EDGE = 1600;
const JPEG_QUALITY = 0.7;

const storage = getStorage(app);

// 長辺1600px以下のJPEGへ縮める（iPhoneの写真そのままだと送信・保存サイズが大きすぎる）
export function compressImage(file: File): Promise<{ blob: Blob; dataUrl: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('画像の変換に失敗しました')); return; }
      ctx.fillStyle = '#fff'; // 透過PNGの背景を白にする（JPEGは透過なし）
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      const bin = atob(dataUrl.split(',')[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      resolve({ blob: new Blob([bytes], { type: 'image/jpeg' }), dataUrl, w: canvas.width, h: canvas.height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('画像を読み込めませんでした'));
    };
    img.src = objectUrl;
  });
}

export async function uploadEventImage(file: File): Promise<EventImage> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('画像の添付にはGoogleログインが必要です');
  const { blob, w, h } = await compressImage(file);
  const path = `users/${uid}/event-images/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
  await uploadBytes(ref(storage, path), blob, { contentType: 'image/jpeg' });
  return { path, w, h };
}

const urlCache = new Map<string, Promise<string>>();

export function getEventImageUrl(path: string): Promise<string> {
  let p = urlCache.get(path);
  if (!p) {
    p = getDownloadURL(ref(storage, path));
    p.catch(() => urlCache.delete(path));
    urlCache.set(path, p);
  }
  return p;
}

export async function deleteEventImages(paths: string[]): Promise<void> {
  await Promise.all(paths.map(async path => {
    urlCache.delete(path);
    try {
      await deleteObject(ref(storage, path));
    } catch (err) {
      console.error('画像の削除に失敗:', path, err);
    }
  }));
}
