import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0A0A0A",
        }}
      >
        <svg width="124" height="60" viewBox="0 0 22.5 11" fill="none">
          <circle cx="5.4" cy="5.5" r="4.275" stroke="#FFFFFF" strokeWidth="2.1" />
          <circle cx="6.5" cy="5.5" r="1.6" fill="#FFFFFF" />
          <circle cx="17.1" cy="5.5" r="4.275" stroke="#FFFFFF" strokeWidth="2.1" />
          <circle cx="18.2" cy="5.5" r="1.6" fill="#5B86FF" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
