import { useEffect, useRef, useState } from 'react';
import type { EventImage } from '../types';
import { uploadEventImage, getEventImageUrl } from '../utils/eventImages';

interface Props {
  images: EventImage[];
  // 渡したときだけ追加・削除できる（渡さなければ表示のみ）
  onChange?: (images: EventImage[]) => void;
}

// 予定の添付画像：サムネ一覧・1枚ずつ削除・タップで拡大・複数枚追加
export default function EventImages({ images, onChange }: Props) {
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // アップロード中に×で外した画像を、完了時に復活させないため最新の一覧を参照する
  const imagesRef = useRef(images);
  useEffect(() => { imagesRef.current = images; }, [images]);

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !onChange) return;
    setError(null);
    setUploading(files.length);
    const results = await Promise.allSettled(files.map(f => uploadEventImage(f)));
    setUploading(0);
    const added = results.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (added.length > 0) onChange([...imagesRef.current, ...added]);
    if (failed.length > 0) {
      const msg = failed[0].reason instanceof Error ? failed[0].reason.message : '保存に失敗しました';
      setError(`${failed.length}枚を添付できませんでした（${msg}）`);
    }
  };

  if (!onChange && images.length === 0) return null;

  return (
    <div className="event-images">
      {(images.length > 0 || uploading > 0) && (
        <div className="event-images-grid">
          {images.map(img => (
            <div key={img.path} className="event-image-thumb">
              <Thumb path={img.path} onOpen={setViewing} />
              {onChange && (
                <button
                  type="button"
                  className="event-image-remove"
                  aria-label="この画像を外す"
                  onClick={() => onChange(images.filter(i => i.path !== img.path))}
                >×</button>
              )}
            </div>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <div key={`u${i}`} className="event-image-thumb event-image-loading">保存中…</div>
          ))}
        </div>
      )}
      {onChange && (
        <>
          <button
            type="button"
            className="event-add-image-btn"
            onClick={() => inputRef.current?.click()}
            disabled={uploading > 0}
          >
            🖼 画像を添付（複数可）
          </button>
          <input ref={inputRef} type="file" accept="image/*" multiple onChange={handleSelect} hidden />
        </>
      )}
      {error && <div className="detail-import-error">{error}</div>}
      {viewing && (
        <div className="event-image-viewer" onClick={() => setViewing(null)}>
          <img src={viewing} alt="添付画像" />
          <button type="button" className="event-image-viewer-close" aria-label="閉じる">×</button>
        </div>
      )}
    </div>
  );
}

function Thumb({ path, onOpen }: { path: string; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    getEventImageUrl(path).then(u => { if (alive) setUrl(u); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [path]);
  if (failed) return <span className="event-image-missing">表示できません</span>;
  if (!url) return <span className="event-image-missing">読込中…</span>;
  return <img src={url} alt="添付画像" onClick={() => onOpen(url)} />;
}
