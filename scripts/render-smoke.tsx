import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { HydroWorkspace } from "../src/hydro/HydroWorkspace.tsx";

const html = renderToStaticMarkup(createElement(HydroWorkspace));
writeFileSync("/tmp/hydro-render.html", html, "utf8");
const required = [
  "山脚泉流",
  "A–A′ 山脚—河槽纵剖面",
  "泉 A · 承压对照",
  "泉 B · 雨水对照",
  "同高程双泉停雨后尾迹",
  "补排收支与储水演化",
  "无法解析的薄层",
  "下载 JSON 记录",
  "下载 CSV 收支",
  "预定开挖点",
];
const missing = required.filter((text) => !html.includes(text));
console.log("rendered html length", html.length);
console.log("missing", missing);
if (missing.length > 0) process.exit(1);
console.log("SSR smoke OK");
