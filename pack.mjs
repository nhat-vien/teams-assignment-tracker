import JSZip from "jszip";
import fs from "node:fs";
const zip = new JSZip();
for (const file of [
  "manifest.json",
  "popup.js",
  "share.js",
  "popup.html",
  "panel.html",
  "panel.js",
  "grades.js",
])
  zip.file(file, fs.readFileSync("extension/" + file));
fs.writeFileSync(
  "dist/TeamsPosts.zip",
  await zip.generateAsync({ type: "nodebuffer" }),
);
