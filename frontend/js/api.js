const API_BASE = ""; // same-origin: backend serves this frontend

async function parseErrorDetail(response) {
  try {
    const body = await response.json();
    if (Array.isArray(body.detail)) {
      // FastAPI/pydantic validation error list
      return body.detail
        .map((d) => `${(d.loc || []).join(".")}: ${d.msg}`)
        .join("\n");
    }
    return body.detail || response.statusText;
  } catch {
    return response.statusText;
  }
}

export async function fetchSample(variant = "jp") {
  const res = await fetch(`${API_BASE}/api/sample?variant=${encodeURIComponent(variant)}`);
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.json();
}

export async function renderSvg(data, seed) {
  const res = await fetch(`${API_BASE}/api/render/svg`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data, seed }),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.text();
}

export async function renderPdfBlob(data, seed) {
  const res = await fetch(`${API_BASE}/api/render/pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data, seed }),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.blob();
}