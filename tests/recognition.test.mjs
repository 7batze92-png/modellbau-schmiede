import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { suggestKit, validJan } from "../lib/recognition.ts";

const refs=JSON.parse(readFileSync(new URL("../lib/scan-manufacturer-data.json",import.meta.url),"utf8"));
test("manufacturer data contains valid barcodes and only supported scales",()=>{
  assert.ok(refs.length>=40);
  for(const r of refs) {
    assert.ok(!r.jan || validJan(r.jan),r.name);
    assert.ok(["1:24","1:12","1:8"].includes(r.scale),r.name);
    assert.ok(r.source.startsWith("https://"));
  }
});
test("manufacturer and article number identify a kit",()=>{
  const s=suggestKit("TAMIYA\nItem No: 24324\n1/24",refs);
  assert.equal(s.matchName,"Subaru BRZ");assert.equal(s.scale,"1:24");
});
test("barcode identifies a kit even without text",()=>{
  const s=suggestKit("",refs,"4905083069929");
  assert.match(s.matchName,/Silvia/i);assert.equal(s.jan,"4905083069929");
});
test("grouped barcodes are recognized after checksum validation",()=>{
  assert.match(suggestKit("4905083-069929",refs).matchName,/Silvia/i);
});
test("ambiguous numbers do not select an arbitrary kit",()=>{
  const r=[{name:"Alpha",manufacturer:"Tamiya",number:"12345",scale:"1:24"},
    {name:"Beta",manufacturer:"Tamiya",number:"12345",scale:"1:24"}];
  assert.equal(suggestKit("Tamiya 12345",r).matchName,"");
});
test("a conflicting manufacturer does not match an article number",()=>{
  assert.equal(suggestKit("Revell 24324",refs).matchName,"");
  assert.equal(validJan("4905083069920"),false);
});
