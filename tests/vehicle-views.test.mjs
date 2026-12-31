import test from "node:test";
import assert from "node:assert/strict";
import { matchVehicleView } from "../lib/vehicle-views.ts";
import { suggestedRegions } from "../lib/vehicle-outlines.ts";
test("matches the manufacturer and exact kit number",()=>{
  const kit={manufacturer:"Tamiya",number:"24354",name:"Ford Mustang GT4",scale:"1:24"};
  const view=matchVehicleView(kit);
  assert.ok(view?.image.includes("24354_1.jpg"));
  assert.equal(matchVehicleView({...kit,manufacturer:"Revell"}),undefined);
  assert.equal(matchVehicleView({...kit,scale:"1:12"}),undefined);
  assert.equal(matchVehicleView({...kit,number:"99999"}),undefined);
  assert.ok(matchVehicleView({...kit,jan:"1234567890123"}));
});
test("uses JAN for series numbers and rejects ambiguous matches",()=>{
  const kit={manufacturer:"Aoshima",number:"13",name:"Nissan PS13 Silvia K's Dia-Package '91",scale:"1:24",jan:"4905083069929"};
  assert.equal(matchVehicleView(kit)?.jan,kit.jan);
  assert.equal(matchVehicleView({...kit,jan:"4900000000000"}),undefined);
  const v=matchVehicleView(kit);
  assert.equal(matchVehicleView(kit,[v,v]),undefined);
});
test("editable suggestions stay inside the preview",()=>{
  const v=matchVehicleView({manufacturer:"Tamiya",number:"24354",name:"Ford Mustang GT4",scale:"1:24"});
  const regions=suggestedRegions(v);
  assert.ok(regions.length>=4);
  for(const r of regions) {
    assert.equal(r.active,false);
    for(const p of [...r.points,...(r.holes || []).flat()]) {
      assert.ok(p.x>=0 && p.x<=800 && p.y>=0 && p.y<=360);
    }
  }
});
