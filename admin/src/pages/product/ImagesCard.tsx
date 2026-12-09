import { useRef, useState } from "react";

import { useAuth } from "../../app/auth";
import { Button, useConfirm, useToast } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import type { Attribute, Product, ProductImage } from "../../lib/types";

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_MB = 10;

export function ImagesCard({ product, attributes, onChanged }: { product: Product; attributes: Attribute[]; onChanged: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [order, setOrder] = useState<ProductImage[] | null>(null);
  const images = order ?? product.images;
  const manage = can("catalog.manage");
  const colorValues = attributes.filter((a) => a.kind === "COLOR").flatMap((a) => a.values);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    const tooBig = list.find((f) => f.size > MAX_MB * 1024 * 1024);
    if (tooBig) {
      toast.error(new ApiError(400, "too_large", `«${tooBig.name}» ${MAX_MB} MB dan katta.`));
      return;
    }
    setUploading(true);
    try {
      await api.uploadImages(product.id, list);
      toast.success(`${list.length} ta rasm yuklandi`);
      onChanged();
    } catch (error) {
      toast.error(error);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const move = async (index: number, delta: number) => {
    const next = [...images];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item!);
    setOrder(next);
    try {
      await api.reorderImages(product.id, next.map((i) => i.id));
      onChanged();
    } catch (error) {
      toast.error(error);
    } finally {
      setOrder(null);
    }
  };

  const remove = async (image: ProductImage) => {
    if (!(await confirm({ title: "Rasmni o‘chirish", text: "Rasm butunlay o‘chiriladi.", confirmLabel: "O‘chirish", danger: true }))) return;
    try {
      await api.deleteImage(image.id);
      onChanged();
    } catch (error) {
      toast.error(error);
    }
  };

  const setColor = async (image: ProductImage, color: number | null) => {
    try {
      await api.updateImage(image.id, { color_value: color });
      onChanged();
    } catch (error) {
      toast.error(error);
    }
  };

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Rasmlar</h2>
          <p>JPG, PNG yoki WEBP, {MAX_MB} MB gacha. Birinchi rasm — asosiy. Server rasmlarni WEBP ga o‘tkazadi.</p>
        </div>
        {manage && (
          <>
            <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => upload(e.target.files)} />
            <Button size="sm" icon="upload" loading={uploading} onClick={() => input.current?.click()}>
              Yuklash
            </Button>
          </>
        )}
      </div>
      <div className="card-body">
        {images.length === 0 ? (
          <p className="muted">Rasm yo‘q. Do‘konda neytral joy-belgi ko‘rsatiladi.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
            {images.map((image, i) => (
              <div key={image.id} style={{ border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden", background: "var(--surface)" }}>
                <div style={{ position: "relative", aspectRatio: "1", background: "var(--surface-2)" }}>
                  <img src={image.thumb} alt={image.alt} style={{ width: "100%", height: "100%", objectFit: "contain", padding: 8 }} />
                  {i === 0 && <span className="badge b-dark plain" style={{ position: "absolute", top: 8, left: 8 }}>Asosiy</span>}
                </div>
                {manage && (
                  <div style={{ padding: 8 }} className="stack">
                    {colorValues.length > 0 && (
                      <select
                        className="select"
                        style={{ height: 32, fontSize: 12.5 }}
                        aria-label="Rang"
                        value={image.color_value ?? ""}
                        onChange={(e) => setColor(image, e.target.value ? Number(e.target.value) : null)}
                      >
                        <option value="">Barcha ranglar</option>
                        {colorValues.map((v) => (
                          <option key={v.id} value={v.id}>{v.value}</option>
                        ))}
                      </select>
                    )}
                    <div className="row between">
                      <div className="row" style={{ gap: 2 }}>
                        <Button size="sm" variant="ghost" icon="chevronLeft" aria-label="Chapga" disabled={i === 0} onClick={() => move(i, -1)} />
                        <Button size="sm" variant="ghost" icon="chevronRight" aria-label="O‘ngga" disabled={i === images.length - 1} onClick={() => move(i, 1)} />
                      </div>
                      <Button size="sm" variant="ghost" icon="trash" aria-label="O‘chirish" onClick={() => remove(image)} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {colorValues.length > 0 && images.length > 0 && (
          <p className="field-hint" style={{ marginTop: 12 }}>Rangga bog‘langan rasmlar mijoz o‘sha rangni tanlaganda ko‘rsatiladi.</p>
        )}
      </div>
    </div>
  );
}
