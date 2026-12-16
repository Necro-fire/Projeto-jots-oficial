import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

mkdirSync("public/leitor", { recursive: true });
for (const path of [
  "zxing-wasm/dist/reader/zxing_reader.wasm",
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
]) {
  copyFileSync(
    "node_modules/" + path,
    "public/leitor/" + path.split("/").pop(),
  );
}
writeFileSync(
  "public/leitor/eng.traineddata",
  gunzipSync(
    readFileSync(
      "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    ),
  ),
);
