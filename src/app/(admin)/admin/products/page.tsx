"use client";
import { useEffect, useState } from "react";

type ProductRow = { id: string; code: string; name: string; category?: string; product_type: string; min_amount: number; max_amount: number; fee_type: string; fee_value: number; is_active: boolean };

export default function AdminProductsPage() {
  const [items, setItems] = useState<ProductRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/core/admin/products").then(r => r.json()).then((j) => {
      if (!active) return;
      if (j.error) setError(j.error); else setItems((j.products || []) as ProductRow[]);
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur"); });
    return () => { active = false; };
  }, []);
  return (
    <div className="card">
      <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".75rem" }}>Produits de crédit</h1>
      {error && <p style={{ color: "#991b1b" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Code</th><th>Nom</th><th>Catégorie</th><th>Min/Max</th><th>Frais</th><th>Actif</th></tr></thead>
          <tbody>{items.map((p) => <tr key={p.id}><td>{p.code}</td><td>{p.name}</td><td>{p.category || p.product_type}</td><td>{p.min_amount}-{p.max_amount}</td><td>{p.fee_type} {p.fee_value}</td><td>{String(p.is_active)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
