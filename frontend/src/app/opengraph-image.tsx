import { ImageResponse } from "next/og";

export const alt = "Quanh Đây — Khám phá quán ngon và dịch vụ quanh bạn";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background:
            "linear-gradient(135deg, #fff7ed 0%, #ffedd5 52%, #fed7aa 100%)",
          color: "#292018",
          display: "flex",
          height: "100%",
          justifyContent: "space-between",
          padding: "72px",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", maxWidth: "720px" }}>
          <div
            style={{
              alignItems: "center",
              color: "#c2410c",
              display: "flex",
              fontSize: 28,
              fontWeight: 700,
              letterSpacing: 4,
            }}
          >
            OCEAN PARK · GIA LÂM
          </div>
          <div style={{ fontSize: 94, fontWeight: 800, letterSpacing: -4, marginTop: 32 }}>
            Quanh Đây
          </div>
          <div style={{ color: "#6b5140", fontSize: 38, marginTop: 20 }}>
            Quán ngon và dịch vụ quanh bạn
          </div>
          <div style={{ color: "#8a6b55", fontSize: 26, marginTop: 28 }}>
            Xem menu · Giá cả · Chỉ đường
          </div>
        </div>
        <div
          style={{
            alignItems: "center",
            background: "#f26a21",
            borderRadius: 48,
            color: "#fff",
            display: "flex",
            fontSize: 150,
            height: 320,
            justifyContent: "center",
            width: 320,
          }}
        >
          🍜
        </div>
      </div>
    ),
    { ...size },
  );
}
