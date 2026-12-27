import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { join, resolve, basename } from "node:path";
const dir = resolve("dist"),
  out = resolve("local-play");
let html = await readFile(join(dir, "index.html"), "utf8");
const ascii = Object.create(null);
for (const name of await readdir(join(dir, "art"))) {
  if (name.endsWith(".svg"))
    ascii[basename(name, ".svg")] =
      "data:image/svg+xml;base64," +
      (await readFile(join(dir, "art", name))).toString("base64");
}
const script = html.match(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/);
const style = html.match(
  /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
);
if (!script || !style)
  throw Error("Vite output does not contain its expected JS and CSS inputs.");
const js = await readFile(join(dir, script[1]), "utf8");
let css = await readFile(join(dir, style[1]), "utf8");
for(const name of ["Nunito-Regular.woff2","Nunito-Bold.woff2"]){
  const encoded="data:font/woff2;base64,"+(await readFile(join(dir,"fonts",name))).toString("base64");
  const absolute="/fonts/"+name,relative=".."+absolute;
  const literal=css.includes(relative)?relative:absolute;
  if(!css.includes(literal))throw Error("Missing local font URL: "+literal);
  css=css.replaceAll(literal,encoded);
}
html = html
  .replace(style[0], () => "<style>" + css + "</style>")
  .replace(
    script[0],
    () =>
      "<script>globalThis.__STATION_ART__=" +
      JSON.stringify(ascii) +
      ';</script><script type="module" src="data:text/javascript;base64,' +
      Buffer.from(js, "utf8").toString("base64") +
      '"></script>',
  );
// The single-file edition must also be able to open the legal text without a network.
for(const name of ["terms","privacy"]){
  const legal=await readFile(join(dir,name+".html"),"utf8");
  const source=JSON.stringify(legal).replaceAll("<","\\u003c");
  const selector=JSON.stringify('a[href="./'+name+'.html"]'); html=html.replace("</body>",()=>'<script>for(const a of document.querySelectorAll('+selector+'))a.href=URL.createObjectURL(new Blob(['+source+'],{type:"text/html;charset=utf-8"}));</script></body>');
}
const license = await readFile(join(dir, "THIRD_PARTY.txt"), "utf8")+"\n\n"+await readFile(join(dir,"fonts","OFL.txt"),"utf8");
html = html.replace(
  "</body>",
  () =>
    '<script type="text/plain" id="licenses">' +
    license.replace(/<\/script/gi, "<\\/script") +
    "</script></body>",
);
await mkdir(out, { recursive: true });
await writeFile(join(out, "Последний вокзал.html"), html);
console.log(
  "Offline HTML:",
  Buffer.byteLength(html),
  "bytes; embedded SVGs:",
  Object.keys(ascii).length,
);
