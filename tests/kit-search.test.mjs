import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchKits, searchLink, validJan } from "../lib/kit-search.ts";
const data=JSON.parse(readFileSync(new URL("../lib/manufacturer-data.json",import.meta.url),"utf8"));
test("finds manufacturer article numbers including leading zeros",()=>{
  const results=searchKits(" revell ","7688",data);
  assert.ok(results.some(r=>r.exact && r.kit.number==="07688"));
  assert.equal(searchKits("Tamiya","7688",data).length,0);
});
test("finds series numbers and JAN separately",()=>{
  assert.ok(searchKits("Aoshima","13",data).some(r=>r.exact && r.kit.seriesNumber==="13"));
  assert.ok(searchKits("Fujimi","4968728048413",data).some(r=>r.exact));
});
test("partial matches are ranked after exact matches and duplicates removed",()=>{
  const item={manufacturer:"Tamiya",name:"Test",number:"24324",scale:"1:24"};
  const results=searchKits("tamiya","243",[item,item,{...item,number:"243"}]);
  assert.equal(results.length,2);
  assert.equal(results[0].kit.number,"243");
  assert.equal(results[0].exact,true);
  assert.equal(results[1].exact,false);
});
test("empty search and external link",()=>{
  assert.deepEqual(searchKits("Tamiya"," ",data),[]);
  assert.equal(new URL(searchLink("Tamiya","24 324")).searchParams.get("q"),"Tamiya 24 324");
});
test("JAN checksum",()=>{
  assert.equal(validJan("4009803076881"),true);
  assert.equal(validJan("4009803076882"),false);
});
