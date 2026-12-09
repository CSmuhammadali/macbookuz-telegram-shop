import { Button } from "../../components/ui";
import type { SpecGroup } from "../../lib/types";

/** Grouped "label: value" specs (e.g. Ekran → Turi: Liquid Retina XDR). */
export function SpecsEditor({ value, onChange, disabled }: { value: SpecGroup[]; onChange: (v: SpecGroup[]) => void; disabled?: boolean }) {
  const update = (index: number, group: SpecGroup) => onChange(value.map((g, i) => (i === index ? group : g)));
  const move = (index: number, delta: number) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item!);
    onChange(next);
  };

  return (
    <div className="stack">
      {value.length === 0 && <p className="muted">Hali xususiyat qo‘shilmagan.</p>}
      {value.map((group, gi) => (
        <div key={gi} style={{ padding: 14, borderRadius: 12, background: "var(--surface-2)" }}>
          <div className="row" style={{ marginBottom: 10 }}>
            <input
              className="input"
              placeholder="Guruh nomi (masalan, Ekran)"
              value={group.title}
              disabled={disabled}
              aria-label="Guruh nomi"
              onChange={(e) => update(gi, { ...group, title: e.target.value })}
              style={{ fontWeight: 650 }}
            />
            <Button size="sm" variant="ghost" icon="arrowUp" aria-label="Yuqoriga" disabled={disabled || gi === 0} onClick={() => move(gi, -1)} />
            <Button size="sm" variant="ghost" icon="arrowDown" aria-label="Pastga" disabled={disabled || gi === value.length - 1} onClick={() => move(gi, 1)} />
            <Button size="sm" variant="ghost" icon="trash" aria-label="Guruhni o‘chirish" disabled={disabled} onClick={() => onChange(value.filter((_, i) => i !== gi))} />
          </div>
          <div className="stack" style={{ gap: 6 }}>
            {group.items.map((item, ii) => (
              <div key={ii} className="row">
                <input
                  className="input"
                  style={{ flex: "0 0 38%" }}
                  placeholder="Nomi"
                  aria-label="Xususiyat nomi"
                  disabled={disabled}
                  value={item.label}
                  onChange={(e) => update(gi, { ...group, items: group.items.map((it, j) => (j === ii ? { ...it, label: e.target.value } : it)) })}
                />
                <input
                  className="input"
                  placeholder="Qiymati"
                  aria-label="Xususiyat qiymati"
                  disabled={disabled}
                  value={item.value}
                  onChange={(e) => update(gi, { ...group, items: group.items.map((it, j) => (j === ii ? { ...it, value: e.target.value } : it)) })}
                />
                <Button size="sm" variant="ghost" icon="x" aria-label="Qatorni o‘chirish" disabled={disabled} onClick={() => update(gi, { ...group, items: group.items.filter((_, j) => j !== ii) })} />
              </div>
            ))}
            <div>
              <Button size="sm" variant="ghost" disabled={disabled} onClick={() => update(gi, { ...group, items: [...group.items, { label: "", value: "" }] })}>
                + Qator
              </Button>
            </div>
          </div>
        </div>
      ))}
      <div>
        <Button size="sm" disabled={disabled} onClick={() => onChange([...value, { title: "", items: [{ label: "", value: "" }] }])}>
          + Guruh qo‘shish
        </Button>
      </div>
      <p className="field-hint">Bo‘sh qatorlar saqlanmaydi.</p>
    </div>
  );
}
