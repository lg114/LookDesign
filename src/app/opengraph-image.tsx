import { ImageResponse } from "next/og";
import { SPECIMENS } from "@/data/specimens";

export const dynamic = "force-static";
export const alt = "LookDesign — Interactive UI & Motion Demos";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CATEGORIES = ["Motion", "Component", "Layout", "Typography"] as const;

export default function OpenGraphImage() {
  const count = SPECIMENS.length;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "row",
          backgroundColor: "#0A0A0A",
          padding: "28px",
          gap: "20px",
          fontFamily: "sans-serif",
          color: "#FFFFFF",
        }}
      >
        {/* Left Hero Brand Card */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "#141414",
            borderRadius: "24px",
            border: "1px solid rgba(255,255,255,0.06)",
            padding: "48px 50px",
          }}
        >
          {/* Top count pill */}
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                backgroundColor: "rgba(255,255,255,0.06)",
                borderRadius: "999px",
                padding: "9px 16px",
                fontSize: "15px",
                color: "#D4D4D4",
                letterSpacing: "0.02em",
              }}
            >
              <div
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "999px",
                  backgroundColor: "#5B86FF",
                }}
              />
              <span>{`${count} Interactive Demos`}</span>
            </div>
          </div>

          {/* Center LookDesign Logo + Subtitle */}
          <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <span
                style={{
                  fontSize: "76px",
                  fontWeight: 700,
                  letterSpacing: "-0.04em",
                  lineHeight: 1,
                  color: "#FFFFFF",
                }}
              >
                L
              </span>
              <svg
                width="98"
                height="47"
                viewBox="0 0 22.5 11"
                fill="none"
                style={{ marginLeft: "2px", marginRight: "3px", marginTop: "14px" }}
              >
                <circle cx="5.4" cy="5.5" r="4.275" stroke="#FFFFFF" strokeWidth="1.55" />
                <circle cx="6.45" cy="5.5" r="1.45" fill="#FFFFFF" />
                <circle cx="17.1" cy="5.5" r="4.275" stroke="#FFFFFF" strokeWidth="1.55" />
                <circle cx="18.15" cy="5.5" r="1.45" fill="#5B86FF" />
              </svg>
              <span
                style={{
                  fontSize: "76px",
                  fontWeight: 700,
                  letterSpacing: "-0.04em",
                  lineHeight: 1,
                  color: "#FFFFFF",
                }}
              >
                kDesign
              </span>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: "24px",
                lineHeight: 1.45,
                color: "#9A9A9A",
                maxWidth: "520px",
              }}
            >
              Curated gallery of tactile UI components, spring physics, and motion craft.
            </div>
          </div>

          {/* Bottom category tags */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {CATEGORIES.map((cat) => (
                <div
                  key={cat}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    backgroundColor: "rgba(255,255,255,0.055)",
                    borderRadius: "9px",
                    padding: "8px 14px",
                    fontSize: "14px",
                    color: "#B8B8B8",
                  }}
                >
                  {cat}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 2x2 Minimal Specimen Preview Grid */}
        <div
          style={{
            width: "448px",
            display: "flex",
            flexDirection: "column",
            gap: "18px",
          }}
        >
          {/* Top Row */}
          <div style={{ flex: 1, display: "flex", gap: "18px" }}>
            {/* Card 1: Elastic Switch */}
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                backgroundColor: "#141414",
                borderRadius: "20px",
                border: "1px solid rgba(255,255,255,0.06)",
                padding: "20px",
              }}
            >
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    width: "84px",
                    height: "46px",
                    borderRadius: "999px",
                    backgroundColor: "#262626",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    padding: "5px",
                  }}
                >
                  <div
                    style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "999px",
                      backgroundColor: "#FAFAFA",
                    }}
                  />
                </div>
              </div>
              <div style={{ display: "flex", fontSize: "13px", color: "#8A8A8A" }}>
                Elastic Switch
              </div>
            </div>

            {/* Card 2: Theme Eclipse */}
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                backgroundColor: "#141414",
                borderRadius: "20px",
                border: "1px solid rgba(255,255,255,0.06)",
                padding: "20px",
              }}
            >
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    width: "66px",
                    height: "66px",
                    borderRadius: "999px",
                    backgroundColor: "#222222",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
                      fill="#FAFAFA"
                    />
                  </svg>
                </div>
              </div>
              <div style={{ display: "flex", fontSize: "13px", color: "#8A8A8A" }}>
                Theme Eclipse
              </div>
            </div>
          </div>

          {/* Bottom Row */}
          <div style={{ flex: 1, display: "flex", gap: "18px" }}>
            {/* Card 3: Chapter Scrubber */}
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                backgroundColor: "#141414",
                borderRadius: "20px",
                border: "1px solid rgba(255,255,255,0.06)",
                padding: "20px",
              }}
            >
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    backgroundColor: "#242424",
                    borderRadius: "999px",
                    padding: "5px 11px",
                    fontSize: "11px",
                    color: "#E5E5E5",
                  }}
                >
                  01:48
                </div>
                <div
                  style={{
                    width: "148px",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      height: "7px",
                      borderRadius: "999px",
                      backgroundColor: "#F5F5F5",
                    }}
                  />
                  <div
                    style={{
                      flex: 1.2,
                      height: "9px",
                      borderRadius: "999px",
                      backgroundColor: "#F5F5F5",
                    }}
                  />
                  <div
                    style={{
                      flex: 1,
                      height: "7px",
                      borderRadius: "999px",
                      backgroundColor: "#2A2A2A",
                    }}
                  />
                </div>
              </div>
              <div style={{ display: "flex", fontSize: "13px", color: "#8A8A8A" }}>
                Chapter Scrub Bar
              </div>
            </div>

            {/* Card 4: Format Toolbar */}
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                backgroundColor: "#141414",
                borderRadius: "20px",
                border: "1px solid rgba(255,255,255,0.06)",
                padding: "20px",
              }}
            >
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "12px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    backgroundColor: "#242424",
                    borderRadius: "10px",
                    padding: "5px 8px",
                    fontSize: "12px",
                    color: "#D4D4D4",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "22px",
                      height: "22px",
                      borderRadius: "6px",
                      backgroundColor: "#FAFAFA",
                      color: "#0A0A0A",
                      fontWeight: 700,
                    }}
                  >
                    B
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "22px",
                      height: "22px",
                    }}
                  >
                    I
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "22px",
                      height: "22px",
                    }}
                  >
                    S
                  </div>
                </div>
                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <div
                    style={{
                      width: "42px",
                      height: "8px",
                      borderRadius: "4px",
                      backgroundColor: "#2C2C2C",
                    }}
                  />
                  <div
                    style={{
                      width: "56px",
                      height: "14px",
                      borderRadius: "4px",
                      backgroundColor: "rgba(250,204,21,0.24)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <div
                      style={{
                        width: "44px",
                        height: "6px",
                        borderRadius: "3px",
                        backgroundColor: "#FEF9C3",
                      }}
                    />
                  </div>
                  <div
                    style={{
                      width: "28px",
                      height: "8px",
                      borderRadius: "4px",
                      backgroundColor: "#2C2C2C",
                    }}
                  />
                </div>
              </div>
              <div style={{ display: "flex", fontSize: "13px", color: "#8A8A8A" }}>
                Format Toolbar
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
